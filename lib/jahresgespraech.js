/* Jahresplanungsgespräch: Regeln für den Wunschtermin.
   Wird von der Seite (components/JahresgespraechBuchung.jsx) UND von der API
   (app/api/jahresgespraech/route.js) benutzt, damit Kalender und Prüfung
   dieselben Tage und Uhrzeiten kennen. Keine Server-Abhängigkeiten hier.

   Ablauf: Partner tragen einen Wunschtermin (Datum + Uhrzeit) in ein Feld ein
   und prüfen ihn. Eine Belegung sieht man nirgends – die API gleicht nur diesen
   einen Wunsch mit dem Microsoft-Kalender ab (lib/msKalender.js), inklusive
   Fahrzeit davor/danach, und meldet "frei" oder "nicht frei". */

export const JG = {
  dauerMin: 60,          // Länge des Gesprächs
  pufferMin: 60,         // Fahrzeit vor UND nach dem Gespräch (An- und Abreise)
  ersterBeginn: "09:00", // frühester Gesprächsbeginn
  letztesEnde: "16:00",  // Gespräch muss bis dahin vorbei sein (letzter Beginn 15:00)
  rasterMin: 30,         // wählbare Uhrzeiten im 30-Minuten-Takt
  vorlaufTage: 2,        // frühestens übermorgen buchbar
  horizontTage: 180,     // höchstens ca. 6 Monate im Voraus
  zeitzone: "Europe/Berlin",
};

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WOCHENTAGE_LANG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

function zuMin(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
}

function zuHhmm(min) {
  return String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");
}

/* Wählbare Gesprächsbeginne: 09:00, 09:30, … 15:00 */
export function uhrzeiten() {
  const liste = [];
  for (let t = zuMin(JG.ersterBeginn); t + JG.dauerMin <= zuMin(JG.letztesEnde); t += JG.rasterMin) liste.push(zuHhmm(t));
  return liste;
}

export function endeVon(hhmm) {
  return zuHhmm(zuMin(hhmm) + JG.dauerMin);
}

/* ---------- Datumsrechnung auf "YYYY-MM-DD" (zeitzonenfrei über UTC) ---------- */

function teile(iso) {
  const [j, m, t] = iso.split("-").map(Number);
  return { j, m, t };
}

function isoAus(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function plusTage(iso, n) {
  const { j, m, t } = teile(iso);
  return isoAus(Date.UTC(j, m - 1, t + n));
}

export function wochentag(iso) {
  const { j, m, t } = teile(iso);
  return new Date(Date.UTC(j, m - 1, t)).getUTCDay(); // 0 = So … 6 = Sa
}

export function istIsoDatum(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ""))) return false;
  const { j, m, t } = teile(s);
  return isoAus(Date.UTC(j, m - 1, t)) === s;
}

/* Heutiges Datum in Deutschland (Server laufen in UTC). */
export function heuteBerlin(jetzt = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: JG.zeitzone, year: "numeric", month: "2-digit", day: "2-digit" }).format(jetzt);
}

export function fruehesterTag(heute) {
  return plusTage(heute, JG.vorlaufTage);
}

export function spaetesterTag(heute) {
  return plusTage(heute, JG.horizontTage);
}

/* ---------- Gesetzliche Feiertage NRW ---------- */

function ostersonntag(j) {
  // Gaußsche Osterformel (Anonymer gregorianischer Algorithmus)
  const a = j % 19, b = Math.floor(j / 100), c = j % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31);
  const tag = ((h + l - 7 * m + 114) % 31) + 1;
  return isoAus(Date.UTC(j, monat - 1, tag));
}

const feiertagCache = new Map();

export function feiertageNRW(j) {
  if (feiertagCache.has(j)) return feiertagCache.get(j);
  const ostern = ostersonntag(j);
  const liste = {
    [`${j}-01-01`]: "Neujahr",
    [plusTage(ostern, -2)]: "Karfreitag",
    [plusTage(ostern, 1)]: "Ostermontag",
    [`${j}-05-01`]: "Tag der Arbeit",
    [plusTage(ostern, 39)]: "Christi Himmelfahrt",
    [plusTage(ostern, 50)]: "Pfingstmontag",
    [plusTage(ostern, 60)]: "Fronleichnam",
    [`${j}-10-03`]: "Tag der Deutschen Einheit",
    [`${j}-11-01`]: "Allerheiligen",
    [`${j}-12-25`]: "1. Weihnachtstag",
    [`${j}-12-26`]: "2. Weihnachtstag",
  };
  feiertagCache.set(j, liste);
  return liste;
}

export function feiertag(iso) {
  return feiertageNRW(teile(iso).j)[iso] || null;
}

/* Warum ein Tag grundsätzlich nicht geht (null = geht). Ohne Kalenderabgleich –
   der kommt erst beim Prüfen über die API. */
export function tagGesperrt(iso, heute) {
  if (!istIsoDatum(iso)) return "ungültig";
  if (iso < fruehesterTag(heute) || iso > spaetesterTag(heute)) return "außerhalb";
  const wt = wochentag(iso);
  if (wt === 0 || wt === 6) return "Wochenende";
  return feiertag(iso);
}

export function datumLang(iso) {
  const { j, m, t } = teile(iso);
  return `${WOCHENTAGE_LANG[wochentag(iso)]}, ${t}. ${MONATE[m - 1]} ${j}`;
}

/* ---------- Zeitzone: deutsche Uhrzeit -> UTC ---------- */

function berlinVersatzMin(utcMs) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: JG.zeitzone, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(new Date(utcMs)).map((x) => [x.type, x.value])
  );
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - utcMs) / 60000;
}

/* "2027-01-12" + "10:00" (deutsche Zeit) -> Zeitstempel in ms (UTC). Sommer-/
   Winterzeit wird berücksichtigt; die Umstellung um 2–3 Uhr nachts betrifft die
   Gesprächszeiten ohnehin nicht. */
export function berlinZuUtcMs(iso, hhmm) {
  const { j, m, t } = teile(iso);
  const [h, mi] = hhmm.split(":").map(Number);
  const naiv = Date.UTC(j, m - 1, t, h, mi);
  return naiv - berlinVersatzMin(naiv) * 60000;
}

/* ---------- Abgleich mit belegten Zeiten ---------- */

function ueberschneidet(a0, a1, b0, b1) {
  return a0 < b1 && b0 < a1;
}

/* belegt: [{ start, ende, fahrzeit }] in ms (UTC).
   - Das Gespräch selbst darf sich mit NICHTS überschneiden.
   - Die Fahrzeit davor/danach darf sich mit keinem Termin überschneiden; nur
     Fahrzeit-Blöcke anderer Jahresgespräche (fahrzeit: true) dürfen dort liegen,
     sonst bräuchte es zwischen zwei Gesprächen zwei Stunden statt einer.
   Gibt true zurück, wenn der Wunschtermin passt. */
export function terminPasst(belegt, beginnMs) {
  const ende = beginnMs + JG.dauerMin * 60000;
  const vorher = beginnMs - JG.pufferMin * 60000;
  const nachher = ende + JG.pufferMin * 60000;
  return !belegt.some((b) =>
    ueberschneidet(beginnMs, ende, b.start, b.ende) ||
    (!b.fahrzeit && (ueberschneidet(vorher, beginnMs, b.start, b.ende) || ueberschneidet(ende, nachher, b.start, b.ende)))
  );
}
