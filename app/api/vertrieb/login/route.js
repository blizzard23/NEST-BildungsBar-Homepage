import {
  antwort,
  gleicheHerkunft,
  neuesToken,
  passwortStimmt,
  sitzungsCookie,
  zugangEingerichtet,
} from "@/lib/vertrieb";
import { clientIp, rateLimitErreicht } from "@/lib/spamSchutz";

/* Login fürs Vertriebscockpit: prüft das Team-Passwort (VERTRIEB_PASSWORT)
   und setzt das signierte Sitzungs-Cookie. 10 Versuche pro IP in 10 Minuten. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req) {
  if (!zugangEingerichtet()) {
    return antwort({ error: "Der Zugang ist noch nicht eingerichtet (VERTRIEB_PASSWORT fehlt)." }, 503);
  }
  if (!gleicheHerkunft(req)) return antwort({ error: "Ungültige Herkunft" }, 403);
  if (rateLimitErreicht("vertrieb-login", clientIp(req), 10)) {
    return antwort({ error: "Zu viele Versuche. Bitte in 10 Minuten erneut probieren." }, 429);
  }

  let body = {};
  try {
    body = await req.json();
  } catch {}

  if (!passwortStimmt(body?.passwort)) {
    // bremst simples Durchprobieren zusätzlich aus
    await new Promise((r) => setTimeout(r, 700));
    return antwort({ error: "Das Passwort stimmt nicht." }, 401);
  }
  return sitzungsCookie(antwort({ ok: true }), neuesToken());
}
