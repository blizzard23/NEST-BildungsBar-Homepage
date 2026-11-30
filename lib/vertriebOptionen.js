/* Vertriebscockpit: Auswahlwerte und Rechenregeln, die Seite und API teilen.
   Hier stehen bewusst keine Partnerdaten, Beiträge oder Zielwerte: Dieses
   Repository ist öffentlich, die Daten liegen nur in Supabase
   (vertrieb_partner, vertrieb_einstellungen, bewerb_state). */

export const OPTIONEN = {
  status: ["aktiv", "still"],
  gespraech: ["offen", "eingeladen", "gebucht", "geführt"],
  paket: ["kein Paket", "Jahrgangspaket", "Ausbildungspaket"],
  gutschein: ["offen", "eingelöst"],
  stadt: ["Wuppertal", "Solingen", "Remscheid", "Essen", "Andere"],
};

/* Spalte -> Typ und Grenzen. Nur diese Felder lassen sich über die API ändern. */
export const FELDER = {
  beitrag: { typ: "geld", max: 100000 },
  status: { typ: "auswahl" },
  gespraech: { typ: "auswahl" },
  ws26: { typ: "zahl", max: 999 },
  ws27: { typ: "zahl", max: 999 },
  paket: { typ: "auswahl" },
  gutschein: { typ: "auswahl" },
  zusatz: { typ: "zahl", max: 999 },
  stadt: { typ: "auswahl" },
  naechster_schritt: { typ: "text", max: 500 },
  branche: { typ: "text", max: 200 },
  ansprech: { typ: "text", max: 300 },
  budget: { typ: "text", max: 500 },
  notiz: { typ: "text", max: 5000 },
};

export const ZIEL_FELDER = {
  jahr: { min: 2020, max: 2100 },
  vorjahr: { min: 2020, max: 2100 },
  preisWorkshop: { min: 0, max: 100000 },
  preisZusatz: { min: 0, max: 100000 },
  workshops: { min: 0, max: 10000 },
  partnerMitWorkshop: { min: 0, max: 10000 },
  gespraeche: { min: 0, max: 10000 },
  gutscheine: { min: 0, max: 10000 },
  zusatz: { min: 0, max: 10000 },
};

export const GRUPPEN = {
  A: "Bestandskunde",
  B: "Aktiv ohne Workshop",
  C: "Still",
  O: "Noch offen",
};

const zahl = (v) => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? 0 : n;
};
export { zahl };

/* A: hatte im Vorjahr Workshops · B: aktiv, aber ohne Workshop · C: still · O: noch offen */
export function gruppe(p) {
  if (zahl(p.ws26) > 0) return "A";
  if (p.status === "aktiv") return "B";
  if (p.status === "still") return "C";
  return "O";
}

export function stufe(p) {
  const b = zahl(p.beitrag);
  if (b <= 0) return "Ohne Beitrag";
  if (b >= 160) return "Groß";
  if (b >= 130) return "Mittel";
  if (b >= 70) return "Klein";
  return "Sonder";
}

/* Ort aus dem Bewerbungstool -> NEST-Standort, solange im Cockpit nichts gesetzt ist */
export function stadtAusOrt(ort) {
  const o = String(ort || "").trim();
  if (!o) return "";
  const treffer = OPTIONEN.stadt.find((s) => s !== "Andere" && o.toLowerCase().startsWith(s.toLowerCase()));
  return treffer || "Andere";
}
