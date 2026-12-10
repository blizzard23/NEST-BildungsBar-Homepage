/* Vergleichsform für Firmennamen: klein, ohne Akzente/Umlaut-Punkte, nur
   Buchstaben und Ziffern. "Alex & Greiff GmbH" und "alex&greiff gmbh" sind
   damit gleich. Genutzt im Browser (Firmen-Dropdown) und auf dem Server
   (Zuordnung von Terminbuchungen). */
export function firmenSchluessel(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}
