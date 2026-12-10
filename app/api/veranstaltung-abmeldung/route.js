import { NextResponse } from "next/server";
import { sendeMail, mailKonfiguriert, absender, empfaengerTeam } from "@/lib/mailer";
import { supabaseServer } from "@/lib/supabaseServer";
import { clientIp, rateLimitErreicht } from "@/lib/spamSchutz";
import { abmeldeBestaetigungsMail, abmeldeTeamMail, seitenUrl } from "@/lib/veranstaltungMail";

/* Abmeldung eines Unternehmens von einer Veranstaltung.
   Schlüssel ist das Abmelde-Token der Anmeldung: Es steht im Link der
   Bestätigungs- und der Erinnerungsmail, im Partner-Portal liest der Partner
   es aus seiner eigenen Anmeldung (RLS).

   GET  ?t=<token>          -> Daten für die Abmeldeseite (ändert nichts)
   POST { token, quelle }   -> abmelden, Team und Unternehmen per Mail informieren

   Bewusst zweistufig: Mail-Scanner (z. B. Outlook Safe Links) rufen Links
   vorab auf. Ein GET darf deshalb niemals abmelden, erst der Klick auf der
   Seite (POST). Die Logik liegt in Supabase (security definer, siehe
   supabase/veranstaltung-erinnerung-abmeldung.sql), es reicht der anon-Key. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IST_TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function antwort(daten, status = 200) {
  return NextResponse.json(daten, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(req) {
  const token = new URL(req.url).searchParams.get("t") || "";
  if (!IST_TOKEN.test(token)) return antwort({ ok: false, error: "Dieser Abmelde-Link ist unvollständig." }, 400);

  const sb = supabaseServer();
  if (!sb) return antwort({ ok: false, error: "Backend nicht verbunden" }, 503);

  const { data, error } = await sb.rpc("veranstaltung_anmeldung_per_token", { p_token: token });
  if (error) {
    console.error("Abmeldung (GET):", error.message);
    return antwort({ ok: false, error: "Die Anmeldung konnte gerade nicht geladen werden." }, 502);
  }
  if (!data) return antwort({ ok: false, error: "Zu diesem Link gibt es keine Anmeldung (mehr)." }, 404);
  return antwort({ ok: true, ...data });
}

export async function POST(req) {
  let b;
  try { b = await req.json(); } catch { return antwort({ ok: false, error: "Ungültige Anfrage" }, 400); }
  const token = String(b.token || "");
  const quelle = b.quelle === "portal" ? "portal" : "mail";
  if (!IST_TOKEN.test(token)) return antwort({ ok: false, error: "Dieser Abmelde-Link ist unvollständig." }, 400);

  if (rateLimitErreicht("veranstaltung-abmeldung", clientIp(req), 20)) {
    return antwort({ ok: false, error: "Zu viele Versuche. Bitte in ein paar Minuten noch einmal probieren." }, 429);
  }

  const sb = supabaseServer();
  if (!sb) return antwort({ ok: false, error: "Backend nicht verbunden" }, 503);

  const { data, error } = await sb.rpc("veranstaltung_abmelden", { p_token: token });
  if (error) {
    console.error("Abmeldung (POST):", error.message);
    return antwort({ ok: false, error: "Die Abmeldung hat gerade nicht geklappt. Bitte versucht es später noch einmal." }, 502);
  }
  if (!data || !data.ok) {
    if (data && data.grund === "vorbei") return antwort({ ok: false, error: "Die Veranstaltung hat bereits stattgefunden." }, 409);
    return antwort({ ok: false, error: "Zu diesem Link gibt es keine Anmeldung (mehr)." }, 404);
  }
  if (data.schon) return antwort({ ok: true, schon: true, abgemeldet_am: data.abgemeldet_am });

  // Team informieren und dem Unternehmen die Abmeldung bestätigen
  const ev = data.veranstaltung;
  const anmeldung = data.anmeldung;
  let mailed = false;
  if (mailKonfiguriert()) {
    const von = absender("NEST BildungsBar");
    try {
      const team = abmeldeTeamMail({ ev, anmeldung, quelle });
      await sendeMail({ from: von, to: empfaengerTeam(), replyTo: anmeldung.email, subject: team.subject, text: team.text });
    } catch (e) { console.error("Abmeldung: Team-Mail fehlgeschlagen –", e?.message); }
    try {
      const mail = abmeldeBestaetigungsMail({ ev, anmeldung, basis: seitenUrl(req) });
      await sendeMail({ from: von, to: anmeldung.email, replyTo: empfaengerTeam(), subject: mail.subject, text: mail.text, html: mail.html });
      mailed = true;
    } catch (e) { console.error("Abmeldung: Bestätigung fehlgeschlagen –", e?.message); }
  }

  return antwort({ ok: true, schon: false, mailed, veranstaltung: { titel: ev.titel, datum: ev.datum, slug: ev.slug, id: ev.id } });
}
