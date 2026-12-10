import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { sendeMail, mailKonfiguriert, absender, empfaengerTeam } from "@/lib/mailer";
import { supabaseServer, supabaseServerAlsNutzer, bearerToken } from "@/lib/supabaseServer";
import { baueIcs, bestaetigungsMail, datumKurz, ortText, seitenUrl } from "@/lib/veranstaltungMail";

/* Anmeldung eines Unternehmens zu einer Veranstaltung:
   - speichert die Anmeldung in Supabase (Tabelle "veranstaltung_anmeldungen")
     mit einem Abmelde-Token; kommt die Anfrage aus dem eingeloggten
     Partner-Portal (Authorization: Bearer <Zugangs-Token>), wird sie
     zusätzlich dem Portal-Konto zugeordnet (partner_id)
   - verschickt eine Benachrichtigung ans NEST-Team
   - verschickt eine Bestätigung ans Unternehmen mit .ics-Kalenderanhang,
     "In Google Kalender"-Link und Abmelde-Link.
   Am Vortag folgt die Erinnerung über /api/cron/erinnerungen.
   Gibt ok:true zurück, sobald das Speichern geklappt hat. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clean(v, max) { return String(v == null ? "" : v).slice(0, max || 300); }
const istEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s || "");

export async function POST(req) {
  let b;
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "Ungültige Anfrage" }, { status: 400 }); }

  const veranstaltungId = clean(b.veranstaltung_id, 60);
  const personen = Math.min(2, Math.max(1, parseInt(b.personen, 10) || 1));
  const begleit = (Array.isArray(b.begleitpersonen) ? b.begleitpersonen : [])
    .map((n) => clean(n, 120).trim()).filter(Boolean).slice(0, personen - 1);
  const anmeldung = {
    veranstaltung_id: veranstaltungId,
    firma: clean(b.firma, 160).trim(),
    name: clean(b.name, 120).trim(),
    email: clean(b.email, 160).trim(),
    telefon: clean(b.telefon, 60).trim() || null,
    personen,
    begleitpersonen: begleit,
    nachricht: clean(b.nachricht, 2000).trim() || null,
    abmelde_token: randomUUID(),
  };
  if (!veranstaltungId || !anmeldung.firma || !anmeldung.name || !istEmail(anmeldung.email)) {
    return NextResponse.json({ ok: false, error: "Pflichtfelder fehlen" }, { status: 400 });
  }
  if (begleit.length < personen - 1) {
    return NextResponse.json({ ok: false, error: "Begleitpersonen müssen benannt werden" }, { status: 400 });
  }

  // Eingeloggt im Partner-Portal? Dann im Namen des Kontos speichern (RLS
  // lässt partner_id nur für das eigene Konto zu). Ungültiges Token: ganz
  // normal als öffentliche Anmeldung weitermachen.
  let sb = supabaseServer();
  if (!sb) return NextResponse.json({ ok: false, error: "Backend nicht verbunden" }, { status: 503 });
  const nutzer = await supabaseServerAlsNutzer(bearerToken(req)).catch(() => null);
  if (nutzer) { sb = nutzer.sb; anmeldung.partner_id = nutzer.user.id; }

  // Veranstaltung laden (öffentliche Read-Policy) – maßgeblich für E-Mail/ICS
  const { data: ev, error: evErr } = await sb
    .from("veranstaltungen").select("*").eq("id", veranstaltungId).maybeSingle();
  if (evErr || !ev) return NextResponse.json({ ok: false, error: "Veranstaltung nicht gefunden" }, { status: 404 });

  // 1) Anmeldung speichern (RLS erlaubt öffentliches INSERT)
  let { error: insErr } = await sb.from("veranstaltung_anmeldungen").insert(anmeldung);
  if (insErr && insErr.code === "PGRST204") {
    // Spalten aus supabase/veranstaltung-erinnerung-abmeldung.sql fehlen noch:
    // Anmeldung trotzdem annehmen, nur ohne Abmelde-Link und Portal-Zuordnung.
    console.error("Veranstaltungs-Anmeldung: Migration veranstaltung_erinnerung_abmeldung fehlt –", insErr.message);
    delete anmeldung.abmelde_token; delete anmeldung.partner_id;
    ({ error: insErr } = await sb.from("veranstaltung_anmeldungen").insert(anmeldung));
  }
  if (insErr) return NextResponse.json({ ok: false, error: "Speichern fehlgeschlagen" }, { status: 502 });

  // 2) E-Mails verschicken (optional, wenn ein Versandweg konfiguriert ist)
  let mailed = false;
  if (mailKonfiguriert()) {
    try {
      const von = absender("NEST BildungsBar");
      const ort = ortText(ev) || "—";
      const wann = datumKurz(ev.datum) + (ev.uhrzeit ? " · " + ev.uhrzeit : "");
      const ics = baueIcs(ev);

      // a) Benachrichtigung ans NEST-Team
      await sendeMail({
        from: von,
        to: empfaengerTeam(),
        replyTo: anmeldung.email,
        subject: "Veranstaltungs-Anmeldung – " + ev.titel + " · " + wann,
        text: [
          "Neue Anmeldung eines Unternehmens zu einer Veranstaltung:", "",
          "Veranstaltung: " + ev.titel,
          "Datum: " + wann,
          "Ort: " + ort, "",
          "Unternehmen: " + anmeldung.firma,
          "Ansprechpartner:in: " + anmeldung.name,
          "E-Mail: " + anmeldung.email,
          "Telefon: " + (anmeldung.telefon || "—"),
          "Personen: " + anmeldung.personen,
          "Begleitung: " + (begleit.length ? begleit.join(", ") : "—"), "",
          "Nachricht: " + (anmeldung.nachricht || "—"),
          ...(anmeldung.partner_id ? ["", "Angemeldet über das Partner-Portal."] : []),
        ].join("\n"),
      });

      // b) Bestätigung ans Unternehmen – mit Kalender-Anhang und Abmelde-Link
      const mail = bestaetigungsMail({ ev, anmeldung, basis: seitenUrl(req) });
      await sendeMail({
        from: von,
        to: anmeldung.email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        icalEvent: { method: "PUBLISH", filename: "termin.ics", content: ics },
        attachments: [{ filename: "termin.ics", content: ics, contentType: "text/calendar; charset=utf-8; method=PUBLISH" }],
      });
      mailed = true;
    } catch (e) { mailed = false; }
  }

  return NextResponse.json({ ok: true, stored: true, mailed, portal: !!anmeldung.partner_id });
}
