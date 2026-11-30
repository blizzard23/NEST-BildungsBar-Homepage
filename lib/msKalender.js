import { createHash } from "crypto";
import { JG } from "@/lib/jahresgespraech";

/* Microsoft-Kalender (Outlook / Microsoft 365) über die Microsoft Graph API.
   Nur auf dem Server benutzen – hier liegen Zugangsdaten.

   Anmeldung als App (Client-Credentials), ohne dass jemand eingeloggt sein muss.
   Nötige Umgebungsvariablen (Einrichtung siehe README, Abschnitt Jahresgespräch):
     MS_TENANT_ID          Verzeichnis-ID (Mandant) aus Microsoft Entra
     MS_CLIENT_ID          Anwendungs-ID der App-Registrierung
     MS_CLIENT_SECRET      geheimer Clientschlüssel (nur in Vercel, nie im Code)
     MS_KALENDER_POSTFACH  Postfach, dessen Kalender abgeglichen wird
   Berechtigung der App: Microsoft Graph -> Anwendungsberechtigung
   "Calendars.ReadWrite" (am besten per Exchange auf dieses eine Postfach begrenzt).

   Fehlen die Variablen, meldet msKalenderKonfiguriert() false und die API nimmt
   Wunschtermine als Anfrage per E-Mail an, statt sie direkt einzutragen. */

const GRAPH = "https://graph.microsoft.com/v1.0";
const TIMEOUT_MS = 12000;
// Kategorie, an der die API ihre eigenen Fahrzeit-Blöcke wiedererkennt.
export const KATEGORIE_FAHRZEIT = "Fahrzeit";
export const KATEGORIE_GESPRAECH = "Jahresgespräch";
// Windows-Zeitzonenname, den Outlook für Deutschland verwendet.
const OUTLOOK_ZEITZONE = "W. Europe Standard Time";

function zugang() {
  const tenant = (process.env.MS_TENANT_ID || "").trim();
  const client = (process.env.MS_CLIENT_ID || "").trim();
  const secret = (process.env.MS_CLIENT_SECRET || "").trim();
  const postfach = (process.env.MS_KALENDER_POSTFACH || "").trim();
  if (!tenant || !client || !secret || !postfach) return null;
  return { tenant, client, secret, postfach };
}

export function msKalenderKonfiguriert() {
  return zugang() !== null;
}

let tokenCache = null; // { wert, gueltigBis }

async function token(z) {
  if (tokenCache && tokenCache.gueltigBis > Date.now() + 60000) return tokenCache.wert;
  const antwort = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(z.tenant)}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: z.client,
      client_secret: z.secret,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const daten = await antwort.json().catch(() => ({}));
  if (!antwort.ok || !daten.access_token) {
    throw new Error("Microsoft-Anmeldung fehlgeschlagen (" + antwort.status + "): " + (daten.error_description || daten.error || "unbekannt"));
  }
  tokenCache = { wert: daten.access_token, gueltigBis: Date.now() + (Number(daten.expires_in) || 3600) * 1000 };
  return tokenCache.wert;
}

async function graph(z, pfad, { method = "GET", body, headers = {} } = {}) {
  const url = pfad.startsWith("https://") ? pfad : GRAPH + pfad;
  const antwort = await fetch(url, {
    method,
    headers: {
      Authorization: "Bearer " + (await token(z)),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const daten = await antwort.json().catch(() => ({}));
  if (!antwort.ok) {
    throw new Error("Microsoft Graph " + antwort.status + ": " + (daten?.error?.message || daten?.error?.code || "Fehler"));
  }
  return daten;
}

function postfachPfad(z) {
  return "/users/" + encodeURIComponent(z.postfach);
}

/* Graph liefert "2026-12-01T08:00:00.0000000" in der per Prefer-Header
   angeforderten Zeitzone (hier UTC) – ohne "Z". */
function utcMs(graphZeit) {
  return Date.parse(String(graphZeit).slice(0, 19) + "Z");
}

/* Alle Termine, die den Zeitraum [vonMs, bisMs) blockieren.
   Zählt als belegt: alles außer "frei" und abgesagten Terminen – also auch
   "mit Vorbehalt", "abwesend" und ganztägige Termine (z. B. Urlaub).
   Rückgabe: [{ start, ende, fahrzeit }] in ms (UTC). */
export async function belegteZeiten(vonMs, bisMs) {
  const z = zugang();
  if (!z) throw new Error("Microsoft-Kalender ist nicht konfiguriert.");
  const query = new URLSearchParams({
    startDateTime: new Date(vonMs).toISOString(),
    endDateTime: new Date(bisMs).toISOString(),
    $select: "start,end,showAs,isCancelled,categories",
    $top: "100",
  });
  let naechste = postfachPfad(z) + "/calendarView?" + query.toString();
  const belegt = [];
  for (let seite = 0; naechste && seite < 10; seite++) {
    const daten = await graph(z, naechste, { headers: { Prefer: 'outlook.timezone="UTC"' } });
    for (const ev of daten.value || []) {
      if (ev.isCancelled || ev.showAs === "free") continue;
      belegt.push({
        start: utcMs(ev.start?.dateTime),
        ende: utcMs(ev.end?.dateTime),
        fahrzeit: Array.isArray(ev.categories) && ev.categories.includes(KATEGORIE_FAHRZEIT),
      });
    }
    naechste = daten["@odata.nextLink"] || null;
  }
  return belegt.filter((b) => Number.isFinite(b.start) && Number.isFinite(b.ende));
}

/* "2027-01-12" + "10:00" + Minuten -> lokale Outlook-Zeit ohne Zeitzonenangabe */
function lokal(datum, hhmm, plusMin = 0) {
  const [j, mo, t] = datum.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const d = new Date(Date.UTC(j, mo - 1, t, h, mi + plusMin));
  return { dateTime: d.toISOString().slice(0, 19), timeZone: OUTLOOK_ZEITZONE };
}

/* Trägt das Gespräch in den Kalender ein und lädt den Partner per Outlook-
   Einladung ein. Davor und danach je ein Fahrzeit-Block, damit die Zeit im
   Kalender sichtbar geblockt ist. Gibt die Event-ID des Gesprächs zurück.
   Die transactionId verhindert doppelte Einträge, falls dieselbe Buchung
   kurz hintereinander zweimal abgeschickt wird (10-Minuten-Fenster, damit eine
   spätere Neubuchung nach einer Absage nicht hängen bleibt). */
export async function terminEintragen({ datum, uhrzeit, unternehmen, name, email, telefon, adresse, nachricht }) {
  const z = zugang();
  if (!z) throw new Error("Microsoft-Kalender ist nicht konfiguriert.");
  const pfad = postfachPfad(z) + "/events";
  const fenster = Math.floor(Date.now() / 600000);
  const kennung = createHash("sha256").update([datum, uhrzeit, email.toLowerCase(), fenster].join("|")).digest("hex").slice(0, 32);

  const beschreibung = [
    "Jahresplanungsgespräch 2027 (über die Website gebucht)",
    "",
    "Unternehmen: " + unternehmen,
    "Ansprechperson: " + name,
    "E-Mail: " + email,
    "Telefon: " + (telefon || "—"),
    "Ort: " + adresse,
    "",
    "Nachricht: " + (nachricht || "—"),
  ].join("\n");

  const gespraech = await graph(z, pfad, {
    method: "POST",
    body: {
      subject: "Jahresplanungsgespräch 2027 – " + unternehmen,
      body: { contentType: "text", content: beschreibung },
      start: lokal(datum, uhrzeit),
      end: lokal(datum, uhrzeit, JG.dauerMin),
      location: { displayName: adresse },
      attendees: [{ emailAddress: { address: email, name }, type: "required" }],
      showAs: "busy",
      categories: [KATEGORIE_GESPRAECH],
      responseRequested: true,
      allowNewTimeProposals: true,
      transactionId: "jg-" + kennung,
    },
  });

  // Fahrzeit-Blöcke: nicht kritisch – scheitern sie, steht das Gespräch trotzdem.
  const fahrt = (titel, start, ende, suffix) =>
    graph(z, pfad, {
      method: "POST",
      body: {
        subject: titel + " · Jahresgespräch " + unternehmen,
        body: { contentType: "text", content: "Fahrzeit (automatisch geblockt)\nOrt: " + adresse },
        start, end: ende,
        location: { displayName: adresse },
        showAs: "busy",
        categories: [KATEGORIE_FAHRZEIT],
        isReminderOn: suffix === "hin",
        reminderMinutesBeforeStart: 15,
        transactionId: "jg-" + kennung.slice(0, 26) + "-" + suffix,
      },
    }).catch((e) => console.warn("Fahrzeit-Block (" + suffix + ") nicht eingetragen: " + e.message));

  await Promise.all([
    fahrt("Anfahrt", lokal(datum, uhrzeit, -JG.pufferMin), lokal(datum, uhrzeit), "hin"),
    fahrt("Rückfahrt", lokal(datum, uhrzeit, JG.dauerMin), lokal(datum, uhrzeit, JG.dauerMin + JG.pufferMin), "zurueck"),
  ]);

  return gespraech.id || null;
}
