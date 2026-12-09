import { einstellungenMitStandard } from "@/lib/ausbildungscheck";

/* Ausbildungscheck – nur serverseitig. Zugang und Firmenliste kommen aus
   lib/vertrieb.js (gleiches Team-Passwort wie das Vertriebscockpit). */

export const EINSTELLUNGEN_SCHLUESSEL = "ausbildungscheck";

export async function ladeEinstellungen(db) {
  const { data, error } = await db
    .from("vertrieb_einstellungen")
    .select("schluessel,wert")
    .in("schluessel", ["ziele", EINSTELLUNGEN_SCHLUESSEL]);
  if (error) throw error;
  const wert = (k) => data.find((z) => z.schluessel === k)?.wert || {};
  return einstellungenMitStandard(wert(EINSTELLUNGEN_SCHLUESSEL), wert("ziele"));
}

export async function ladeCheck(db, id) {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db.from("ausbildungscheck").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

export function integrationen() {
  return {
    lexoffice: Boolean(process.env.LEXOFFICE_API_KEY),
    lexofficeApp: (process.env.LEXOFFICE_APP_URL || "https://app.lexoffice.de").replace(/\/$/, ""),
    hubspot: Boolean(process.env.HUBSPOT_TOKEN),
  };
}

/* Fehlermeldung, wenn die Tabelle noch nicht angelegt ist (supabase/ausbildungscheck.sql) */
export function tabelleFehlt(err) {
  const m = `${err?.message || ""} ${err?.code || ""}`;
  return /ausbildungscheck/.test(m) && /(does not exist|42P01|PGRST205|schema cache)/i.test(m);
}
