import { antwort, bewerbungstoolFirmen, datenbank, wache } from "@/lib/vertrieb";
import { FELDER } from "@/lib/vertriebOptionen";

/* „Zuordnung korrigieren": überträgt die Vertriebsdaten von einem Unternehmen
   aus dem Bewerbungstool auf ein anderes. Hat das Ziel schon Daten, werden nur
   leere Felder ergänzt. Die Verknüpfung zum Partnerunternehmen im
   Partner-Portal (partner_firmen) zieht mit. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;

  let body = {};
  try {
    body = await req.json();
  } catch {}
  const von = typeof body.von === "string" ? body.von.trim() : "";
  const nach = typeof body.nach === "string" ? body.nach.trim() : "";
  if (!von || !nach || von === nach) return antwort({ error: "Bitte ein anderes Unternehmen wählen." }, 400);

  const db = datenbank();
  try {
    const bt = await bewerbungstoolFirmen(db);
    if (!bt.firmen.has(von) || !bt.firmen.has(nach)) {
      return antwort({ error: "Beide Unternehmen müssen im Bewerbungstool stehen." }, 404);
    }

    const { data: zeilen, error } = await db.from("vertrieb_partner").select("*").in("firma", [von, nach]);
    if (error) throw error;
    const quelle = zeilen.find((z) => z.firma === von);
    const ziel = zeilen.find((z) => z.firma === nach);
    if (!quelle) return antwort({ error: "Zu diesem Eintrag gibt es keine Vertriebsdaten." }, 404);

    if (!ziel) {
      const { error: e } = await db.from("vertrieb_partner").update({ firma: nach }).eq("firma", von);
      if (e) throw e;
    } else {
      const ergaenzt = {};
      for (const f of Object.keys(FELDER)) {
        if ((ziel[f] === null || ziel[f] === "") && quelle[f] !== null && quelle[f] !== "") ergaenzt[f] = quelle[f];
      }
      if (Object.keys(ergaenzt).length) {
        const { error: e1 } = await db.from("vertrieb_partner").update(ergaenzt).eq("firma", nach);
        if (e1) throw e1;
      }
      // Partnerunternehmen fürs Partner-Portal (Explore-Gutscheine) mitnehmen,
      // solange das Ziel noch keins hat; sonst verliert es beim Löschen die Stufe.
      const { data: pf, error: ePf } = await db.from("partner_firmen").select("vertrieb_firma").in("vertrieb_firma", [von, nach]);
      if (ePf) console.warn("/api/vertrieb/verknuepfen: partner_firmen –", ePf.message);
      else if (pf.some((x) => x.vertrieb_firma === von) && !pf.some((x) => x.vertrieb_firma === nach)) {
        const { error: e3 } = await db.from("partner_firmen").update({ vertrieb_firma: nach }).eq("vertrieb_firma", von);
        if (e3) throw e3;
      }
      const { error: e2 } = await db.from("vertrieb_partner").delete().eq("firma", von);
      if (e2) throw e2;
    }
    return antwort({ ok: true });
  } catch (err) {
    console.error("/api/vertrieb/verknuepfen:", err?.message || err);
    return antwort({ error: "Verknüpfen fehlgeschlagen." }, 500);
  }
}
