import { antwort, datenbank, wache, zieleWert } from "@/lib/vertrieb";

/* Ziele und Preise des Vertriebsjahres (vertrieb_einstellungen, Schlüssel "ziele") */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;

  let body = {};
  try {
    body = await req.json();
  } catch {}
  const { wert, fehler } = zieleWert(body?.ziele);
  if (fehler) return antwort({ error: fehler }, 400);

  const { error } = await datenbank()
    .from("vertrieb_einstellungen")
    .upsert({ schluessel: "ziele", wert }, { onConflict: "schluessel" });
  if (error) {
    console.error("/api/vertrieb/ziele:", error.message);
    return antwort({ error: "Ziele nicht gespeichert." }, 500);
  }
  return antwort({ ok: true, ziele: wert });
}
