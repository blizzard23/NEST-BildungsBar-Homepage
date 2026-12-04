/**
 * NEST Explore – Termin-Alarm im Partner-Login
 *
 * Partner legen fest, welche NEST-Explore-Termine für sie interessant sind:
 * Schulform, Abschluss, Jahrgang und Ort. Jeder Termin auf nest-explore.de
 * trägt dieselben Angaben (Admin-Portal dort). Wird ein passender Termin
 * veröffentlicht, schickt nest-explore.de automatisch eine Mail – mit
 * Gutscheincode, falls das Unternehmen noch einen offenen hat.
 *
 * Die Listen sind eine Kopie von lib/explore-kriterien.js im Messe-Projekt.
 * Die Schlüssel (key) stehen so in der Datenbank und werden dort in
 * explore_erlaubt() geprüft (supabase/explore-termin-alarm.sql). Neue Werte
 * also immer an allen drei Stellen ergänzen; Beschriftungen dürfen sich
 * frei ändern.
 */

export const SCHULFORMEN = [
  { key: "hauptschule", label: "Hauptschule" },
  { key: "realschule", label: "Realschule" },
  { key: "sekundarschule", label: "Sekundarschule" },
  { key: "gesamtschule", label: "Gesamtschule" },
  { key: "gymnasium", label: "Gymnasium" },
  { key: "foerderschule", label: "Förderschule" },
  { key: "berufskolleg", label: "Berufskolleg" },
  { key: "weiterbildung", label: "Weiterbildung (z. B. VHS)" },
];

export const ABSCHLUESSE = [
  { key: "esa", label: "Erster Schulabschluss", hinweis: "früher Hauptschulabschluss nach Klasse 9" },
  { key: "eesa", label: "Erweiterter Erster Schulabschluss", hinweis: "früher Hauptschulabschluss nach Klasse 10" },
  { key: "msa", label: "Mittlerer Schulabschluss", hinweis: "Realschulabschluss, Fachoberschulreife" },
  { key: "fhr", label: "Fachabitur", hinweis: "Fachhochschulreife" },
  { key: "abitur", label: "Abitur", hinweis: "Allgemeine Hochschulreife" },
];

export const JAHRGAENGE = [
  { key: "8", label: "Klasse 8" },
  { key: "9", label: "Klasse 9" },
  { key: "10", label: "Klasse 10" },
  { key: "11", label: "EF (Klasse 11)" },
  { key: "12", label: "Q1 (Klasse 12)" },
  { key: "13", label: "Q2 (Klasse 13)" },
  { key: "kurs", label: "Kurse ohne Jahrgang" },
];

const nachKey = (liste) => Object.fromEntries(liste.map((e) => [e.key, e]));
const SCHULFORM_NACH_KEY = nachKey(SCHULFORMEN);
const ABSCHLUSS_NACH_KEY = nachKey(ABSCHLUESSE);
const OBERSTUFE = { 11: "EF", 12: "Q1", 13: "Q2" };

/** Nur bekannte Schlüssel, in der Reihenfolge der Liste, ohne Doppelte. */
export function bereinigt(werte, liste) {
  const gewaehlt = new Set(Array.isArray(werte) ? werte.map(String) : []);
  return liste.map((e) => e.key).filter((k) => gewaehlt.has(k));
}

export function schulformText(key) {
  return (SCHULFORM_NACH_KEY[key] || {}).label || "";
}

export function abschlussText(keys) {
  return bereinigt(keys, ABSCHLUESSE).map((k) => ABSCHLUSS_NACH_KEY[k].label).join(", ");
}

/** ["9","10"] → "Klasse 9/10", ["11","12"] → "EF/Q1", ["10","11"] → "Klasse 10, EF" */
export function jahrgangText(keys) {
  const k = bereinigt(keys, JAHRGAENGE);
  const teile = [];
  const sek1 = k.filter((j) => Number(j) <= 10);
  const sek2 = k.filter((j) => OBERSTUFE[j]).map((j) => OBERSTUFE[j]);
  if (sek1.length) teile.push(`Klasse ${sek1.join("/")}`);
  if (sek2.length) teile.push(sek2.join("/"));
  if (k.includes("kurs")) teile.push("Kurse");
  return teile.join(", ");
}

/** Sind Schulform, Abschluss und Jahrgang am Termin gepflegt? */
export function zielgruppeVollstaendig(t) {
  return !!(t && t.schulform && bereinigt(t.abschluesse, ABSCHLUESSE).length && bereinigt(t.jahrgaenge, JAHRGAENGE).length);
}

/** Kurzfassung für Listen und Mails: "Gymnasium · Abitur · EF" */
export function zielgruppeText(t) {
  return [schulformText(t?.schulform), abschlussText(t?.abschluesse), jahrgangText(t?.jahrgaenge)]
    .filter(Boolean)
    .join(" · ");
}

/* ── Abgleich Termin ↔ Kriterien ────────────────────────────────────────────
   Muss zu explore_ort_passt / explore_profil_passt in der Datenbank passen:
   Die Datenbank entscheidet, wer die Mail bekommt, hier wird nur angezeigt,
   welche Termine passen. */

// Standorte der BildungsBar – stehen immer zur Auswahl
export const STANDARD_ORTE = ["Wuppertal", "Solingen", "Remscheid", "Essen"];

/** "Wuppertal-Oberbarmen" → "Wuppertal" (für die Auswahlliste) */
export function stadtAusOrt(ort) {
  return String(ort || "").split(/\s*[-,/(]\s*/)[0].trim();
}

/** Leere Liste = alle Orte. Sonst muss der Ort mit einem gewählten Ort beginnen. */
export function ortPasst(ort, orte) {
  const liste = (orte || []).map((o) => String(o || "").trim().toLowerCase()).filter(Boolean);
  if (!liste.length) return true;
  const t = String(ort || "").trim().toLowerCase();
  return liste.some((w) => t.startsWith(w) && ["", "-", " ", ",", "/", "("].includes(t.charAt(w.length)));
}

/**
 * Passt ein Termin zu den Kriterien? Leere Liste = egal. Gemeldet werden nur
 * Termine mit vollständiger Zielgruppe – dasselbe gilt hier.
 */
export function terminPasst(profil, termin) {
  if (!profil || !termin || !zielgruppeVollstaendig(termin)) return false;
  const schnitt = (a, b) => (a || []).some((x) => (b || []).includes(x));
  return (!profil.schulformen?.length || profil.schulformen.includes(termin.schulform))
    && (!profil.abschluesse?.length || schnitt(termin.abschluesse, profil.abschluesse))
    && (!profil.jahrgaenge?.length || schnitt(termin.jahrgaenge, profil.jahrgaenge))
    && ortPasst(termin.ort, profil.orte);
}
