import { NextResponse } from "next/server";
import { sendeMail, mailKonfiguriert, absender, empfaengerTeam } from "@/lib/mailer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { clientIp, rateLimitErreicht } from "@/lib/spamSchutz";
import { buchungsAbsageMail, buchungsAbsageTeamMail } from "@/lib/terminMail";
import { seitenUrl } from "@/lib/veranstaltungMail";
import { IST_ABSAGE_TOKEN, terminVorbei } from "@/lib/terminAbsage";
import { verarbeiteFreiePlaetze } from "@/lib/warteliste";
import { supabaseServer } from "@/lib/supabaseServer";

/* Absage eines Beratungstermins durch den Gast (lib/terminAbsage.js).

   GET  ?t=<token>   -> Termin für die Absageseite (ändert nichts)
   POST { token }    -> absagen, Team und Gast per Mail informieren

   Bewusst zweistufig: Mail-Scanner und Link-Vorschauen (z. B. in WhatsApp)
   rufen Links vorab auf. Ein GET darf deshalb nie absagen, erst der Klick
   auf der Seite (POST). Die Tabelle buchungen ist für Besucher gesperrt,
   deshalb liest und schreibt diese Route mit dem Service-Role-Client. An
   den Browser gehen nur Termin und Vorname, keine Kontaktdaten. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IST_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function antwort(daten, status = 200) {
  return NextResponse.json(daten, { status, headers: { "Cache-Control": "no-store" } });
}

function oeffentlich(b) {
  return {
    standort: b.standort,
    datum: b.datum,
    datum_text: b.datum_text,
    uhrzeit: b.uhrzeit,
    vorname: String(b.name || "").trim().split(/\s+/)[0] || "",
    abgesagt_am: b.abgesagt_am,
    vorbei: terminVorbei(b.datum),
  };
}

async function laden(db, token) {
  const { data, error } = await db.from("buchungen").select("*").eq("absage_token", token).maybeSingle();
  if (error) throw error;
  return data;
}

export async function GET(req) {
  const token = new URL(req.url).searchParams.get("t") || "";
  if (!IST_ABSAGE_TOKEN.test(token)) return antwort({ ok: false, error: "Dieser Link ist unvollständig." }, 400);

  const db = supabaseAdmin();
  if (!db) return antwort({ ok: false, error: "Backend nicht verbunden" }, 503);

  try {
    const b = await laden(db, token);
    if (!b) return antwort({ ok: false, error: "Zu diesem Link gibt es keinen Termin (mehr)." }, 404);
    return antwort({ ok: true, ...oeffentlich(b) });
  } catch (e) {
    console.error("Terminabsage (GET):", e?.message || e);
    return antwort({ ok: false, error: "Der Termin konnte gerade nicht geladen werden." }, 502);
  }
}

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return antwort({ ok: false, error: "Ungültige Anfrage" }, 400); }
  const token = String(body?.token || "");
  if (!IST_ABSAGE_TOKEN.test(token)) return antwort({ ok: false, error: "Dieser Link ist unvollständig." }, 400);

  if (rateLimitErreicht("termin-absage", clientIp(req), 20)) {
    return antwort({ ok: false, error: "Zu viele Versuche. Bitte probier es in ein paar Minuten noch einmal." }, 429);
  }

  const db = supabaseAdmin();
  if (!db) return antwort({ ok: false, error: "Backend nicht verbunden" }, 503);

  let b;
  try {
    b = await laden(db, token);
  } catch (e) {
    console.error("Terminabsage (POST, laden):", e?.message || e);
    return antwort({ ok: false, error: "Die Absage hat gerade nicht geklappt. Bitte probier es später noch einmal." }, 502);
  }
  if (!b) return antwort({ ok: false, error: "Zu diesem Link gibt es keinen Termin (mehr)." }, 404);
  if (b.abgesagt_am) return antwort({ ok: true, schon: true, abgesagt_am: b.abgesagt_am });
  if (terminVorbei(b.datum)) return antwort({ ok: false, error: "Dieser Termin liegt bereits in der Vergangenheit." }, 409);

  // Nur setzen, wenn noch nicht abgesagt: Ein Doppelklick verschickt keine zweite Mail.
  const jetzt = new Date().toISOString();
  const { data: geaendert, error } = await db
    .from("buchungen").update({ abgesagt_am: jetzt })
    .eq("id", b.id).is("abgesagt_am", null)
    .select("id");
  if (error) {
    console.error("Terminabsage (POST, speichern):", error.message);
    return antwort({ ok: false, error: "Die Absage hat gerade nicht geklappt. Bitte probier es später noch einmal." }, 502);
  }
  if (!geaendert || !geaendert.length) return antwort({ ok: true, schon: true, abgesagt_am: jetzt });

  // Team informieren und dem Gast die Absage bestätigen
  let mailed = false;
  if (mailKonfiguriert()) {
    const von = absender("NEST BildungsBar");
    try {
      const team = buchungsAbsageTeamMail({ buchung: b });
      await sendeMail({
        from: von, to: empfaengerTeam(),
        replyTo: IST_EMAIL.test(b.email || "") ? b.email : undefined,
        subject: team.subject, text: team.text,
      });
    } catch (e) { console.error("Terminabsage: Team-Mail fehlgeschlagen –", e?.message); }
    if (IST_EMAIL.test(b.email || "")) {
      try {
        const mail = buchungsAbsageMail({ buchung: b, basis: seitenUrl(req) });
        await sendeMail({ from: von, to: b.email, replyTo: empfaengerTeam(), subject: mail.subject, text: mail.text, html: mail.html });
        mailed = true;
      } catch (e) { console.error("Terminabsage: Bestätigung fehlgeschlagen –", e?.message); }
    }
  }

  // Der Platz ist frei: Warteliste sofort informieren (der Trigger auf
  // buchungen hat ihn in warteliste_freie_plaetze eingetragen)
  try {
    await verarbeiteFreiePlaetze({ admin: db, sb: supabaseServer() }, { basis: seitenUrl(req) });
  } catch (e) { console.error("Terminabsage: Warteliste nicht informiert –", e?.message || e); }

  return antwort({ ok: true, schon: false, mailed, abgesagt_am: jetzt });
}
