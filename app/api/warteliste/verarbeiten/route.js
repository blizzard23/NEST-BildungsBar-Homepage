import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { supabaseServer } from "@/lib/supabaseServer";
import { clientIp, rateLimitErreicht } from "@/lib/spamSchutz";
import { seitenUrl } from "@/lib/veranstaltungMail";
import { verarbeiteFreiePlaetze } from "@/lib/warteliste";

/* Freigewordene Plätze sofort an die Warteliste melden. Das Partner-Portal
   ruft das nach dem Löschen einer Buchung auf (die Absage über den Link
   erledigt das selbst, der tägliche Cron holt Liegengebliebenes nach).
   Bewusst ohne Login: Verarbeitet werden nur Plätze, die der Datenbank-
   Trigger als frei gemeldet hat, und jede Person bekommt je Termin höchstens
   einen Hinweis. Antwort enthält nur Zahlen. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req) {
  if (rateLimitErreicht("warteliste-verarbeiten", clientIp(req), 20)) {
    return NextResponse.json({ ok: false, error: "Zu viele Aufrufe" }, { status: 429 });
  }
  const admin = supabaseAdmin();
  if (!admin) return NextResponse.json({ ok: false, error: "Backend nicht verbunden" }, { status: 503 });
  const r = await verarbeiteFreiePlaetze({ admin, sb: supabaseServer() }, { basis: seitenUrl(req) });
  return NextResponse.json({ ok: !r.fehler, plaetze: r.plaetze, hinweise: r.hinweise }, { status: r.fehler ? 500 : 200 });
}
