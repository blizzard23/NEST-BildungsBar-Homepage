import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { clientIp, rateLimitErreicht } from "@/lib/spamSchutz";
import { IST_UUID, meldeAb } from "@/lib/warteliste";

/* Von der Warteliste austragen (Link aus den Mails: /warteliste/abmelden/<token>).
   GET  ?t=<token>  -> Eintrag für die Seite (ändert nichts)
   POST { token }   -> austragen
   Wie bei der Terminabsage zweistufig, weil Mail-Scanner Links vorab öffnen.
   An den Browser gehen nur Vorname, Standorte und Status. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function antwort(daten, status = 200) {
  return NextResponse.json(daten, { status, headers: { "Cache-Control": "no-store" } });
}
function oeffentlich(e) {
  return {
    vorname: String(e.name || "").trim().split(/\s+/)[0] || "",
    standorte: e.standorte || [],
    status: e.status,
    gueltig_bis: e.gueltig_bis,
  };
}

export async function GET(req) {
  const token = new URL(req.url).searchParams.get("t") || "";
  if (!IST_UUID.test(token)) return antwort({ ok: false, error: "Dieser Link ist unvollständig." }, 400);
  const admin = supabaseAdmin();
  if (!admin) return antwort({ ok: false, error: "Backend nicht verbunden" }, 503);
  const { data, error } = await admin.from("warteliste").select("*").eq("token", token).maybeSingle();
  if (error) {
    console.error("Warteliste abmelden (GET):", error.message);
    return antwort({ ok: false, error: "Der Eintrag konnte gerade nicht geladen werden." }, 502);
  }
  if (!data) return antwort({ ok: false, error: "Zu diesem Link gibt es keinen Eintrag (mehr) auf der Warteliste." }, 404);
  return antwort({ ok: true, ...oeffentlich(data) });
}

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return antwort({ ok: false, error: "Ungültige Anfrage" }, 400); }
  const token = String(body?.token || "");
  if (!IST_UUID.test(token)) return antwort({ ok: false, error: "Dieser Link ist unvollständig." }, 400);
  if (rateLimitErreicht("warteliste-abmelden", clientIp(req), 20)) {
    return antwort({ ok: false, error: "Zu viele Versuche. Bitte probier es in ein paar Minuten noch einmal." }, 429);
  }
  const admin = supabaseAdmin();
  if (!admin) return antwort({ ok: false, error: "Backend nicht verbunden" }, 503);
  try {
    const e = await meldeAb(admin, token);
    if (!e) return antwort({ ok: false, error: "Zu diesem Link gibt es keinen Eintrag (mehr) auf der Warteliste." }, 404);
    return antwort({ ok: true, schon: !!e.schon, ...oeffentlich(e) });
  } catch (e) {
    console.error("Warteliste abmelden (POST):", e?.message || e);
    return antwort({ ok: false, error: "Das Austragen hat gerade nicht geklappt. Bitte probier es später noch einmal." }, 502);
  }
}
