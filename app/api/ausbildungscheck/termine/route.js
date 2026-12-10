import { antwort, bewerbungstoolFirmen, datenbank, wache } from "@/lib/vertrieb";
import { TABELLE, cockpitGebucht, cockpitNachAbsage, terminTabelleFehlt } from "@/lib/jahresgespraechServer";

/* Termine aus /jahresgespraech im Ausbildungscheck pflegen (gleicher Login
   wie das Vertriebscockpit).
   PATCH { id, firma? , status? }
     firma   Firmenname aus dem Bewerbungstool (Schlüssel wie im Ausbildungscheck)
             oder null = Zuordnung aufheben
     status  "gebucht" (z. B. Anfrage von Hand bestätigt) | "abgesagt" (entfernen)
   Das Vertriebscockpit folgt: gebucht -> Stufe "gebucht"; abgesagt -> zurück
   auf "offen", wenn kein anderer Termin des Unternehmens mehr gebucht ist. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SPALTEN = "id,firma,unternehmen,name,email,telefon,adresse,nachricht,datum,uhrzeit,status,erstellt_am";

export async function PATCH(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;
  let body = {};
  try {
    body = (await req.json()) || {};
  } catch {}
  const id = typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  if (!id) return antwort({ error: "Termin fehlt" }, 400);

  const db = datenbank();
  try {
    const { data: alt, error: e1 } = await db.from(TABELLE).select(SPALTEN).eq("id", id).maybeSingle();
    if (e1) throw e1;
    if (!alt) return antwort({ error: "Termin nicht gefunden" }, 404);

    const neu = {};
    if (body.firma !== undefined) {
      if (body.firma === null || body.firma === "") {
        neu.firma = null;
      } else {
        const firma = typeof body.firma === "string" ? body.firma.trim() : "";
        const bt = await bewerbungstoolFirmen(db);
        if (!bt.firmen.has(firma)) return antwort({ error: "Dieses Unternehmen steht nicht (mehr) im Bewerbungstool." }, 404);
        neu.firma = firma;
      }
    }
    if (body.status !== undefined) {
      if (!["gebucht", "abgesagt"].includes(body.status)) return antwort({ error: "Ungültiger Status" }, 400);
      neu.status = body.status;
    }
    if (!Object.keys(neu).length) return antwort({ error: "Nichts zu speichern" }, 400);

    const { data, error } = await db.from(TABELLE).update(neu).eq("id", id).select(SPALTEN).single();
    if (error) throw error;

    // Vertriebscockpit nachziehen (Fehler nur protokollieren)
    try {
      if (data.status === "gebucht" && data.firma) await cockpitGebucht(db, data.firma);
      const altGebucht = alt.status === "gebucht" && alt.firma;
      if (altGebucht && (data.status !== "gebucht" || data.firma !== alt.firma)) await cockpitNachAbsage(db, alt.firma);
    } catch (err) {
      console.warn("/api/ausbildungscheck/termine: Vertriebscockpit nicht aktualisiert –", err?.message || err);
    }

    return antwort({ ok: true, termin: data });
  } catch (err) {
    console.error("/api/ausbildungscheck/termine:", err?.message || err);
    if (terminTabelleFehlt(err)) return antwort({ error: "Die Tabelle fehlt noch: bitte supabase/jahresgespraech.sql in Supabase ausführen." }, 500);
    return antwort({ error: "Nicht gespeichert." }, 500);
  }
}
