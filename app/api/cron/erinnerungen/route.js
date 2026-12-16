import { NextResponse } from "next/server";
import { sendeMail, mailKonfiguriert, absender, empfaengerTeam } from "@/lib/mailer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { erinnerungsMail, seitenUrl } from "@/lib/veranstaltungMail";
import { sendeWhatsAppErinnerung, WHATSAPP_ADRESSEN } from "@/lib/whatsapp";
import { buchungsErinnerungsMail, STANDORT_ADRESSEN, ERINNERUNG_TAGE_VORHER, terminKurz } from "@/lib/terminMail";
import { heuteBerlin, plusTage } from "@/lib/terminRegeln";
import { verarbeiteFreiePlaetze, wartelisteAufraeumen } from "@/lib/warteliste";
import { supabaseServer } from "@/lib/supabaseServer";

/* Täglicher Cron (siehe vercel.json), zwei voneinander unabhängige Teile:
   1) Terminbuchungen: allen, die in den nächsten DREI Tagen
      (ERINNERUNG_TAGE_VORHER) einen Beratungstermin haben und noch nicht
      erinnert wurden, eine freundliche Erinnerung per E-Mail und zusätzlich
      per WhatsApp, wenn die
      Person das bei der Buchung angehakt hat (Spalte whatsapp_erinnerung,
      Opt-in; Versand in lib/whatsapp.js). Beide enthalten den Absage-Link
      (lib/terminAbsage.js); abgesagte Termine werden nicht erinnert.
   2) Veranstaltungen: allen Unternehmen, die zu einer Veranstaltung von
      MORGEN angemeldet (und nicht abgemeldet) sind, eine Erinnerung mit
      Abmelde-Button.
   Bei Buchungen von heute wird nicht erinnert, die Bestätigungsmail ist
   gerade erst gekommen; sie sind am nächsten Tag dran (wenn der Termin dann
   noch nicht heute ist).
   3) Warteliste (lib/warteliste.js): freigewordene Plätze, die noch nicht
      gemeldet wurden, nachholen; abgelaufene Einträge beenden, alte löschen.
   Schutz: Vercel sendet bei gesetztem CRON_SECRET den Header
   "Authorization: Bearer <CRON_SECRET>". */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Morgiges Datum nach deutscher Zeit (der Server läuft auf UTC; um 16:00 UTC
   ist das derselbe Tag, bei manuellen Aufrufen kurz vor Mitternacht nicht). */
function morgenISO() {
  const heute = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  const [j, m, t] = heute.split("-").map(Number);
  const d = new Date(Date.UTC(j, m - 1, t + 1));
  return d.toISOString().slice(0, 10);
}

export async function POST(req) { return handle(req); }
export async function GET(req) { return handle(req); }

async function handle(req) {
  // Zugriffsschutz
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.get("authorization") || "";
    if (auth !== "Bearer " + secret) {
      return NextResponse.json({ ok: false, error: "Nicht autorisiert" }, { status: 401 });
    }
  }

  const sb = supabaseAdmin();
  if (!sb) return NextResponse.json({ ok: false, error: "SUPABASE_SERVICE_ROLE_KEY fehlt" }, { status: 503 });

  const tag = morgenISO();
  const kannMailen = mailKonfiguriert();
  const von = absender("NEST BildungsBar");

  const buchungen = await buchungsErinnerungen(sb, kannMailen, von);
  const veranstaltungen = await veranstaltungsErinnerungen(sb, tag, kannMailen, von);
  const warteliste = {
    ...(await verarbeiteFreiePlaetze({ admin: sb, sb: supabaseServer() }, { basis: seitenUrl() })),
    ...(await wartelisteAufraeumen(sb)),
  };
  if (warteliste.fehler) console.error("Warteliste im Cron:", warteliste.fehler);

  const fehler = buchungen.fehler || veranstaltungen.fehler;
  return NextResponse.json(
    { ok: !fehler, tag, bis: buchungen.bis, anzahl: buchungen.anzahl || 0, mails: buchungen.mails || 0, whatsapps: buchungen.whatsapps || 0, buchungen, veranstaltungen, warteliste },
    { status: fehler ? 500 : 200 },
  );
}

const IST_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* 1) Beratungstermine (Tabelle buchungen) */
const berlinDatum = (ts) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(ts));

async function buchungsErinnerungen(sb, kannMailen, von) {
  const heute = heuteBerlin();
  const bis = plusTage(heute, ERINNERUNG_TAGE_VORHER);
  const { data: alle, error } = await sb
    .from("buchungen").select("*")
    .gt("datum", heute).lte("datum", bis)
    .is("erinnert_am", null).is("abgesagt_am", null);
  if (error) return { fehler: error.message };
  // Heute gebucht? Dann erst morgen erinnern.
  const termine = (alle || []).filter((t) => !t.created_at || berlinDatum(t.created_at) < heute);
  if (!termine.length) return { bis, anzahl: 0, mails: 0, whatsapps: 0 };

  const basis = seitenUrl();
  let mails = 0, whatsapps = 0;
  for (const t of termine) {
    // Text + HTML mit Adresse, Kontakt und Impressum (lib/terminMail.js);
    // Antworten (z. B. Absagen) gehen per Reply-To ans Team.
    if (kannMailen && IST_EMAIL.test(t.email || "")) {
      const mail = buchungsErinnerungsMail({ buchung: t, basis });
      try {
        await sendeMail({ from: von, to: t.email, replyTo: empfaengerTeam(), subject: mail.subject, text: mail.text, html: mail.html });
        mails++;
      } catch (e) {
        console.error("Erinnerung für Buchung " + t.id + " nicht verschickt:", e?.message || e);
      }
    }

    // Nur mit ausdrücklicher Einwilligung aus dem Buchungsformular
    if (t.whatsapp_erinnerung === true) {
      const gesendet = await sendeWhatsAppErinnerung(t.telefon, {
        vorname: String(t.name || "").trim().split(/\s+/)[0],
        wann: terminKurz(t),
        adresse: WHATSAPP_ADRESSEN[String(t.standort || "").trim()] ||
          STANDORT_ADRESSEN[String(t.standort || "").trim()] || "NEST BildungsBar " + t.standort,
      }, { absageToken: t.absage_token, buchungId: t.id });
      if (gesendet) whatsapps++;
    }

    await sb.from("buchungen").update({ erinnert_am: new Date().toISOString().slice(0, 10) }).eq("id", t.id);
  }
  return { bis, anzahl: termine.length, mails, whatsapps };
}

/* 2) Veranstaltungen (Tabelle veranstaltung_anmeldungen).
   erinnert_am wird nur nach erfolgreichem Versand gesetzt: Ein zweiter
   Aufruf am selben Tag holt fehlgeschlagene Mails nach, ohne jemanden
   doppelt zu erinnern. */
async function veranstaltungsErinnerungen(sb, tag, kannMailen, von) {
  const { data: evs, error } = await sb.from("veranstaltungen").select("*").eq("datum", tag);
  if (error) return { fehler: error.message };
  if (!evs || !evs.length) return { veranstaltungen: 0, anmeldungen: 0, mails: 0 };

  const { data: anmeldungen, error: anErr } = await sb
    .from("veranstaltung_anmeldungen").select("*")
    .in("veranstaltung_id", evs.map((e) => e.id))
    .is("abgemeldet_am", null).is("erinnert_am", null);
  if (anErr) return { fehler: anErr.message };

  const evMap = Object.fromEntries(evs.map((e) => [e.id, e]));
  const basis = seitenUrl();
  let mails = 0, fehlgeschlagen = 0;
  for (const a of anmeldungen || []) {
    if (!kannMailen || !IST_EMAIL.test(a.email || "")) continue;
    const mail = erinnerungsMail({ ev: evMap[a.veranstaltung_id], anmeldung: a, basis });
    try {
      await sendeMail({ from: von, to: a.email, replyTo: empfaengerTeam(), subject: mail.subject, text: mail.text, html: mail.html });
      mails++;
      await sb.from("veranstaltung_anmeldungen").update({ erinnert_am: new Date().toISOString() }).eq("id", a.id);
    } catch (e) {
      fehlgeschlagen++;
      console.error("Veranstaltungs-Erinnerung an", a.email, "fehlgeschlagen –", e?.message);
    }
  }
  return { veranstaltungen: evs.length, anmeldungen: (anmeldungen || []).length, mails, fehlgeschlagen };
}
