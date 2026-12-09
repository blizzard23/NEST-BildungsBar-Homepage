import { antwort, datenbank, wache } from "@/lib/vertrieb";
import { einstellungenBereinigen } from "@/lib/ausbildungscheck";
import { EINSTELLUNGEN_SCHLUESSEL, ladeEinstellungen } from "@/lib/ausbildungscheckServer";

/* Preise und Regeln des Ausbildungschecks (nur mit Login).
   PUT { preise, offenStaffel, offenBis, paketRabatt, mwst, gueltigTage, hinweis } */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PUT(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;
  let body = {};
  try {
    body = await req.json();
  } catch {}

  const db = datenbank();
  try {
    const wert = einstellungenBereinigen(body);
    const { error } = await db
      .from("vertrieb_einstellungen")
      .upsert({ schluessel: EINSTELLUNGEN_SCHLUESSEL, wert }, { onConflict: "schluessel" });
    if (error) throw error;
    return antwort({ ok: true, einstellungen: await ladeEinstellungen(db) });
  } catch (err) {
    console.error("/api/ausbildungscheck/einstellungen:", err?.message || err);
    return antwort({ error: "Nicht gespeichert." }, 500);
  }
}
