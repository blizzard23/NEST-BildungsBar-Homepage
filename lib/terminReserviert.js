/* Fest reservierte Plätze je Standort und Beratungstag ("YYYY-MM-DD": Anzahl) –
   z. B. Gruppen oder Gäste, die außerhalb der Website angemeldet sind.
   Sie zählen zusätzlich zu den Online-Buchungen aus der Tabelle "buchungen":
   im Kalender (über /api/verfuegbarkeit), bei der Kapazitätsprüfung in
   /api/buchung und in der Auslastung im Admin-Bereich.
   Wird später ein Online-Platz frei (Buchung gelöscht), wird er wieder buchbar. */
export const RESERVIERT = {
  Wuppertal: {
    // Stand 30.11.2026: Online-Buchungen + Reserviert = gewünschte Belegung
    "2027-01-07": 2, // 1 + 2 = 3/4 -> noch 1 frei
    "2027-01-12": 2, // 2 + 2 = 4/4 -> ausgebucht
    "2027-01-19": 1, // 2 + 1 = 3/4 -> noch 1 frei
    "2027-01-21": 1, // 2 + 1 = 3/4 -> noch 1 frei
    "2027-01-26": 1, // 2 + 1 = 3/4 -> noch 1 frei
  },
};

export function reserviertAm(standort, datum) {
  return (RESERVIERT[standort] || {})[datum] || 0;
}

/* Rechnet die reservierten Plätze ab `abDatum` (einschließlich) in eine
   Belegung { "YYYY-MM-DD": anzahl } ein und gibt sie zurück. */
export function mitReserviert(standort, belegung, abDatum) {
  const tage = RESERVIERT[standort] || {};
  Object.keys(tage).forEach((k) => {
    if (!abDatum || k >= abDatum) belegung[k] = (belegung[k] || 0) + tage[k];
  });
  return belegung;
}
