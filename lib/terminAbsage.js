/* Absage eines Beratungstermins (Tabelle "buchungen") durch den Gast.

   Jede Buchung hat einen geheimen Schlüssel (Spalte absage_token, uuid). Der
   Link /termin-absagen/<token> steht in der Bestätigungs- und der
   Erinnerungsmail und hinter dem Button „Termin absagen“ der
   WhatsApp-Erinnerung. Die Seite zeigt erst den Termin, abgesagt wird erst
   per Klick (Mail-Scanner und Link-Vorschauen rufen Links vorab auf).

   Abgesagte Buchungen bleiben in der Tabelle (abgesagt_am gesetzt), zählen
   aber nicht mehr zur Belegung: Der Platz ist sofort wieder buchbar. */

export const IST_ABSAGE_TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function absageLink(basis, token) {
  if (!token) return null;
  return `${basis}/termin-absagen/${encodeURIComponent(token)}`;
}

// Heutiges Datum (YYYY-MM-DD) nach deutscher Zeit
export function heuteBerlin() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
}

// Ein Termin lässt sich bis einschließlich zum Termintag absagen.
export function terminVorbei(datum) {
  return !!datum && String(datum).slice(0, 10) < heuteBerlin();
}
