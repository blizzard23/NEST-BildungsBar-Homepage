import { antwort, gleicheHerkunft, sitzungsCookie } from "@/lib/vertrieb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req) {
  if (!gleicheHerkunft(req)) return antwort({ error: "Ungültige Herkunft" }, 403);
  return sitzungsCookie(antwort({ ok: true }), "");
}
