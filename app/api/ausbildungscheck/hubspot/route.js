import { antwort, bewerbungstoolFirmen, datenbank, wache } from "@/lib/vertrieb";
import { zusammenfassung } from "@/lib/ausbildungscheck";
import { ladeCheck, ladeEinstellungen, tabelleFehlt } from "@/lib/ausbildungscheckServer";

/* Eintrag in HubSpot: Notiz mit der Zusammenfassung am Unternehmen.
   POST { id, firmaId? }  sucht das Unternehmen über den Namen. Gibt es mehrere
   Treffer, kommt eine Auswahl zurück (firmaId beim zweiten Aufruf mitschicken).
   Braucht HUBSPOT_TOKEN (Private App mit Lesezugriff auf Unternehmen und
   Schreibzugriff auf Notizen). */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API = "https://api.hubapi.com";

async function hubspot(pfad, optionen = {}) {
  const res = await fetch(`${API}${pfad}`, {
    ...optionen,
    headers: {
      Authorization: `Bearer ${process.env.HUBSPOT_TOKEN}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    cache: "no-store",
  });
  const daten = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HubSpot ${res.status}${daten?.message ? `: ${daten.message}` : ""}`);
  return daten;
}

async function firmenSuchen(name) {
  const genau = await hubspot("/crm/v3/objects/companies/search", {
    method: "POST",
    body: JSON.stringify({
      filterGroups: [{ filters: [{ propertyName: "name", operator: "EQ", value: name }] }],
      properties: ["name", "city", "domain"],
      limit: 10,
    }),
  });
  if (genau.results?.length) return genau.results;
  const frei = await hubspot("/crm/v3/objects/companies/search", {
    method: "POST",
    body: JSON.stringify({ query: name, properties: ["name", "city", "domain"], limit: 10 }),
  });
  return frei.results || [];
}

const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const alsHtml = (text) =>
  text
    .split("\n")
    .map((z) => (z.trim() === "" ? "" : /^[A-ZÄÖÜ ]+$/.test(z) ? `<p><strong>${escape(z)}</strong></p>` : `<p>${escape(z)}</p>`))
    .join("");

export async function POST(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;
  if (!process.env.HUBSPOT_TOKEN) {
    return antwort({ error: "HubSpot ist noch nicht verbunden (HUBSPOT_TOKEN fehlt in Vercel).", code: "NICHT_VERBUNDEN" }, 503);
  }
  let body = {};
  try {
    body = await req.json();
  } catch {}

  const db = datenbank();
  try {
    const check = await ladeCheck(db, body.id);
    if (!check) return antwort({ error: "Gespräch nicht gefunden" }, 404);
    const [bt, e] = await Promise.all([bewerbungstoolFirmen(db), ladeEinstellungen(db)]);
    const firmaName = bt.firmen.get(check.firma)?.name || check.firma;

    let firmaId = typeof body.firmaId === "string" && /^\d{1,20}$/.test(body.firmaId) ? body.firmaId : null;
    let firmaHubspot = null;
    if (!firmaId) {
      const treffer = await firmenSuchen(firmaName);
      const exakt = treffer.filter((t) => (t.properties?.name || "").trim().toLowerCase() === firmaName.trim().toLowerCase());
      const auswahl = exakt.length === 1 ? exakt : treffer.length === 1 ? treffer : null;
      if (!auswahl) {
        if (!treffer.length) {
          return antwort({ error: `In HubSpot gibt es kein Unternehmen „${firmaName}“. Bitte dort anlegen oder den Namen angleichen.`, code: "NICHT_GEFUNDEN" }, 404);
        }
        return antwort(
          {
            error: "Mehrere passende Unternehmen in HubSpot. Bitte eins auswählen.",
            code: "AUSWAHL",
            treffer: treffer.map((t) => ({ id: t.id, name: t.properties?.name || "", ort: t.properties?.city || "", domain: t.properties?.domain || "" })),
          },
          409
        );
      }
      firmaId = auswahl[0].id;
      firmaHubspot = auswahl[0].properties?.name || firmaName;
    }

    const notiz = await hubspot("/crm/v3/objects/notes", {
      method: "POST",
      body: JSON.stringify({
        properties: { hs_timestamp: new Date().toISOString(), hs_note_body: alsHtml(zusammenfassung(firmaName, check.antworten, e)) },
        // 190 = Notiz -> Unternehmen (HubSpot-Standardverknüpfung)
        associations: [{ to: { id: firmaId }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 190 }] }],
      }),
    });

    const { data, error } = await db
      .from("ausbildungscheck")
      .update({ hubspot_id: String(notiz.id), hubspot_am: new Date().toISOString() })
      .eq("id", check.id)
      .select()
      .single();
    if (error) throw error;
    return antwort({ ok: true, check: data, firma: firmaHubspot || firmaName });
  } catch (err) {
    console.error("/api/ausbildungscheck/hubspot:", err?.message || err);
    if (tabelleFehlt(err)) return antwort({ error: "Die Tabelle fehlt noch: bitte supabase/ausbildungscheck.sql ausführen." }, 500);
    return antwort({ error: `Nicht in HubSpot eingetragen. ${err?.message || ""}`.trim() }, 502);
  }
}
