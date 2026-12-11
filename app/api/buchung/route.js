import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { sendeMail, mailKonfiguriert, absender, empfaengerTeam } from "@/lib/mailer";
import { supabaseServer } from "@/lib/supabaseServer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { clientIp, rateLimitErreicht, spamGrund } from "@/lib/spamSchutz";
import { reserviertAm } from "@/lib/terminReserviert";
import { buchungsBestaetigungsMail } from "@/lib/terminMail";
import { seitenUrl } from "@/lib/veranstaltungMail";
import { whatsappKonfiguriert } from "@/lib/whatsapp";

/* Terminbuchung: speichert die Anfrage in Supabase (Tabelle "buchungen")
   UND verschickt eine E-Mail über SMTP (lima-city).
   Gibt ok:true zurück, sobald mindestens eines davon geklappt hat.
   Erwartet zusätzlich hp (Honeypot) und t (Ausfüllzeit in ms) für den
   Spamschutz – siehe lib/spamSchutz. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clean(v, max) { return String(v == null ? "" : v).slice(0, max || 300); }

export async function POST(req) {
  let b;
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "Ungültige Anfrage" }, { status: 400 }); }

  const buchung = {
    standort: clean(b.standort, 60),
    datum: /^\d{4}-\d{2}-\d{2}$/.test(b.datum || "") ? b.datum : null,
    datum_text: clean(b.datumText, 80),
    uhrzeit: clean(b.uhrzeit, 40),
    name: clean(b.name, 120),
    email: clean(b.email, 160),
    telefon: clean(b.telefon, 60),
    schule: clean(b.schule, 160),
    nachricht: clean(b.nachricht, 2000),
    // Schlüssel für den Absage-Link (lib/terminAbsage.js). Hier erzeugt, weil
    // die Bestätigungsmail ihn braucht und Besucher die Tabelle nicht lesen dürfen.
    absage_token: randomUUID(),
  };
  // Freiwillige WhatsApp-Erinnerung (Opt-in im Formular). Nur speichern, wenn
  // eine brauchbare Telefonnummer da ist und WhatsApp überhaupt eingerichtet ist –
  // sonst würden wir in der Bestätigungsmail etwas versprechen, das nicht kommt.
  buchung.whatsapp_erinnerung = b.whatsapp === true && whatsappKonfiguriert() &&
    buchung.telefon.replace(/\D/g, "").length >= 10;
  if (!buchung.name || !buchung.standort || !buchung.uhrzeit) {
    return NextResponse.json({ ok: false, error: "Pflichtfelder fehlen" }, { status: 400 });
  }

  // Spamschutz: Spam still verwerfen (ok:true), damit Bots keine Rückmeldung bekommen.
  // Wichtig auch für die Kapazität – Spam-Buchungen würden sonst echte Plätze blockieren.
  const ip = clientIp(req);
  const grund = rateLimitErreicht("buchung", ip, 3)
    ? "Rate-Limit überschritten"
    : spamGrund({
        honeypot: b.hp,
        ausfuellZeitMs: b.t,
        kurzfelder: [buchung.name, buchung.email, buchung.telefon, buchung.schule],
        text: buchung.nachricht,
      });
  if (grund) {
    console.warn("Buchungs-Spam verworfen (" + grund + ") von " + ip);
    return NextResponse.json({ ok: true, stored: false, mailed: false });
  }

  let stored = false, mailed = false;

  const KAPAZITAET = { Wuppertal: 4, Essen: 2, Solingen: 2, Remscheid: 2 };
  // Neue Standorte sind bis zum Start gesperrt (buchbar erst ab Oktober 2026)
  const BUCHBAR_AB = { Solingen: "2026-10-01", Remscheid: "2026-10-01" };
  // Gesperrte Zeiträume an laufenden Standorten (von/bis einschließlich).
  // Muss zu STANDORTE.gesperrt in public/assets/nest-app.js passen.
  const GESPERRT = { Essen: [{ von: "2026-09-01", bis: "2026-09-30" }] };
  // An ALLEN Standorten gesperrt (Weihnachtspause).
  // Muss zu GESPERRT_ALLE in public/assets/nest-app.js passen.
  const GESPERRT_ALLE = [{ von: "2026-12-24", bis: "2027-01-01" }];
  const cap = KAPAZITAET[buchung.standort] || 0;
  const sb = supabaseServer();
  const admin = supabaseAdmin();

  const ab = BUCHBAR_AB[buchung.standort];
  if (ab && buchung.datum && buchung.datum < ab) {
    return NextResponse.json({ ok: false, error: "noch nicht buchbar" }, { status: 409 });
  }

  const zeitraeume = GESPERRT_ALLE.concat(GESPERRT[buchung.standort] || []);
  if (buchung.datum && zeitraeume.some((z) => buchung.datum >= z.von && buchung.datum <= z.bis)) {
    return NextResponse.json({ ok: false, error: "Zeitraum gesperrt" }, { status: 409 });
  }

  // 0) Kapazität prüfen (max. 4 in Wuppertal, 2 in Essen pro Tag)
  if (cap && buchung.datum) {
    let anzahl = 0, gezaehlt = false;
    if (admin) {
      const { count, error } = await admin
        .from("buchungen").select("*", { count: "exact", head: true })
        .eq("standort", buchung.standort).eq("datum", buchung.datum)
        .is("abgesagt_am", null); // abgesagte Termine geben den Platz frei
      if (!error) { anzahl = count || 0; gezaehlt = true; }
    }
    if (!gezaehlt && sb) {
      const { data, error } = await sb.rpc("termin_belegung", { p_standort: buchung.standort });
      if (!error && Array.isArray(data)) {
        const row = data.find((r) => String(r.datum).slice(0, 10) === buchung.datum);
        anzahl = row ? Number(row.anzahl) || 0 : 0; gezaehlt = true;
      }
    }
    // Fest reservierte Plätze (lib/terminReserviert.js) zählen mit
    anzahl += reserviertAm(buchung.standort, buchung.datum);
    if (anzahl >= cap) {
      return NextResponse.json({ ok: false, error: "ausgebucht" }, { status: 409 });
    }
  }

  // 1) In Supabase speichern (RLS erlaubt öffentliches INSERT)
  if (sb) {
    let { error } = await sb.from("buchungen").insert(buchung);
    // Spalten für Absage-Link/WhatsApp noch nicht angelegt (supabase/buchungen.sql)?
    // Dann die Buchung ohne sie speichern, statt sie zu verlieren.
    if (error && /absage_token|whatsapp_erinnerung/.test(error.message || "")) {
      console.warn("buchungen: Spalten absage_token/whatsapp_erinnerung fehlen – Buchung ohne gespeichert.");
      const { absage_token, whatsapp_erinnerung, ...ohne } = buchung; // eslint-disable-line no-unused-vars
      ({ error } = await sb.from("buchungen").insert(ohne));
      if (!error) { buchung.absage_token = null; buchung.whatsapp_erinnerung = false; }
    }
    if (error) console.error("Buchung nicht gespeichert:", error.message);
    stored = !error;
  }
  // Ohne gespeicherte Buchung führt der Absage-Link ins Leere
  if (!stored) buchung.absage_token = null;

  // 2) E-Mail verschicken (optional, wenn ein Versandweg konfiguriert ist)
  if (mailKonfiguriert()) {
    try {
      const text = [
        "Neue Terminbuchung über die Website:", "",
        "Standort: " + buchung.standort + (b.adresse ? " (" + clean(b.adresse, 120) + ")" : ""),
        "Datum: " + (buchung.datum_text || buchung.datum || "—"),
        "Uhrzeit: " + buchung.uhrzeit, "",
        "Name: " + buchung.name,
        "E-Mail: " + (buchung.email || "—"),
        "Telefon: " + (buchung.telefon || "—"),
        "WhatsApp-Erinnerung: " + (buchung.whatsapp_erinnerung ? "ja" : "nein"),
        "Schule/Klasse: " + (buchung.schule || "—"), "",
        "Nachricht: " + (buchung.nachricht || "—"),
      ].join("\n");
      const von = absender("NEST BildungsBar");
      const wann = (buchung.datum_text || buchung.datum) + " um " + buchung.uhrzeit;

      // a) Benachrichtigung ans NEST-Team
      await sendeMail({
        from: von,
        to: empfaengerTeam(),
        replyTo: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buchung.email) ? buchung.email : undefined,
        subject: "Terminbuchung – " + buchung.standort + " · " + wann,
        text,
      });

      // b) Bestätigung an die buchende Person – mit Kalenderanhang. Antworten
      //    (z. B. Absagen) gehen per Reply-To ans Team, nicht an die
      //    Absenderadresse (die ist bei Resend meist eine noreply-Adresse).
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buchung.email)) {
        const mail = buchungsBestaetigungsMail({ buchung, basis: seitenUrl(req) });
        await sendeMail({
          from: von,
          to: buchung.email,
          replyTo: empfaengerTeam(),
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          ...(mail.ics ? {
            icalEvent: { method: "PUBLISH", filename: "termin.ics", content: mail.ics },
            attachments: [{ filename: "termin.ics", content: mail.ics, contentType: "text/calendar; charset=utf-8; method=PUBLISH" }],
          } : {}),
        });
      }
      mailed = true;
    } catch (e) { mailed = false; }
  }

  if (!stored && !mailed) {
    return NextResponse.json({ ok: false, error: "Weder Speichern noch Mailversand möglich" }, { status: 502 });
  }
  return NextResponse.json({ ok: true, stored, mailed });
}
