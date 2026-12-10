/* Gemeinsame Bausteine für die Mails rund um Veranstaltungs-Anmeldungen:
   Bestätigung (/api/veranstaltung-anmeldung), Erinnerung am Vortag
   (/api/cron/erinnerungen) und Abmeldung (/api/veranstaltung-abmeldung).

   Jede Mail kommt als Text und als HTML. Im HTML sind die Links Buttons, im
   Text stehen sie als Adresse. Werte aus Formularen und der Datenbank werden
   im HTML immer über esc() eingesetzt. */

const STANDARD_SEITE = "https://nest-bildungsbar.de";

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WOCHENTAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

function pad(n) { return String(n).padStart(2, "0"); }

export function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* Basisadresse der Seite für Links in Mails. Bevorzugt NEXT_PUBLIC_SITE_URL,
   sonst der Host der Anfrage (Preview-Deployments), sonst die Hauptdomain.
   Der Cron übergibt keine Anfrage: Vercel ruft ihn über die Deployment-URL
   auf, die in Mails nichts zu suchen hat. */
export function seitenUrl(req) {
  const konfiguriert = (process.env.NEXT_PUBLIC_SITE_URL || "").trim();
  if (konfiguriert) return konfiguriert.replace(/\/+$/, "");
  if (req) {
    const proto = req.headers.get("x-forwarded-proto") || "https";
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    if (host) return `${proto}://${host}`;
  }
  return STANDARD_SEITE;
}

export function abmeldeLink(basis, token) {
  return `${basis}/veranstaltungen/abmelden?t=${encodeURIComponent(token)}`;
}

export function veranstaltungsLink(basis, ev) {
  return `${basis}/veranstaltungen/${encodeURIComponent(ev.slug || ev.id)}`;
}

/* "2026-12-11" -> "Freitag, 11. Dezember 2026" */
export function datumLang(iso) {
  const [j, m, t] = String(iso || "").split("-").map(Number);
  if (!j || !m || !t) return String(iso || "");
  const d = new Date(j, m - 1, t);
  return `${WOCHENTAGE[d.getDay()]}, ${t}. ${MONATE[m - 1]} ${j}`;
}

/* "2026-12-11" -> "11.12.2026" (für Betreffzeilen) */
export function datumKurz(iso) {
  const [j, m, t] = String(iso || "").split("-").map(Number);
  if (!j || !m || !t) return String(iso || "");
  return `${pad(t)}.${pad(m)}.${j}`;
}

// Adresse + Ort; den Ort nicht doppelt, wenn er schon in der Adresse steht
export function ortText(ev) {
  const adresse = String(ev.adresse || "").trim();
  const ort = String(ev.ort || "").trim();
  if (adresse && ort && adresse.toLowerCase().includes(ort.toLowerCase())) return adresse;
  return [adresse, ort].filter(Boolean).join(", ");
}

export function mapsLink(ev) {
  const ort = ortText(ev);
  return ort ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(ort) : "";
}

function personenText(personen, begleit) {
  const n = personen || 1;
  const liste = (Array.isArray(begleit) ? begleit : []).filter((b) => b && String(b).trim());
  return n + (n === 1 ? " Person" : " Personen") + (liste.length ? " (mit " + liste.join(", ") + ")" : "");
}

// ---------------------------------------------------------------------
// Kalender: .ics-Datei und "In Google Kalender"-Link
// ---------------------------------------------------------------------

// ICS-Textwerte escapen (Backslash, Komma, Semikolon, Zeilenumbruch)
function icsEsc(s) { return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => "\\" + m).replace(/\r?\n/g, "\\n"); }
// Lange ICS-Zeilen auf 75 Zeichen falten
function icsFold(line) {
  if (line.length <= 75) return line;
  let out = line.slice(0, 75); let rest = line.slice(75);
  while (rest.length > 74) { out += "\r\n " + rest.slice(0, 74); rest = rest.slice(74); }
  return out + "\r\n " + rest;
}
function stampUTC(d) { return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + "T" + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + "Z"; }

// Start-/Endzeit aus dem freien Uhrzeit-Text lesen (z. B. "17:00–19:00")
function parseZeiten(uhrzeit) {
  const treffer = String(uhrzeit || "").match(/(\d{1,2})[:.](\d{2})/g) || [];
  const toMin = (t) => { const [h, m] = t.replace(".", ":").split(":").map(Number); return { h, m }; };
  if (!treffer.length) return null;
  const start = toMin(treffer[0]);
  const ende = treffer[1] ? toMin(treffer[1]) : { h: (start.h + 2) % 24, m: start.m };
  return { start, ende };
}

// ICS-Datei (floating local time, passend für Europe/Berlin)
export function baueIcs(ev) {
  const [j, mo, t] = String(ev.datum).split("-").map(Number);
  const zeiten = parseZeiten(ev.uhrzeit);
  const lokal = (h, m) => `${j}${pad(mo)}${pad(t)}T${pad(h)}${pad(m)}00`;
  let dtStart, dtEnd;
  if (zeiten) {
    dtStart = "DTSTART:" + lokal(zeiten.start.h, zeiten.start.m);
    dtEnd = "DTEND:" + lokal(zeiten.ende.h, zeiten.ende.m);
  } else {
    const naechster = new Date(j, mo - 1, t + 1);
    dtStart = "DTSTART;VALUE=DATE:" + `${j}${pad(mo)}${pad(t)}`;
    dtEnd = "DTEND;VALUE=DATE:" + `${naechster.getFullYear()}${pad(naechster.getMonth() + 1)}${pad(naechster.getDate())}`;
  }
  const ort = ortText(ev);
  const zeilen = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NEST BildungsBar//Veranstaltungen//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    "UID:" + (ev.id || Date.now()) + "@nest-bildungsbar.de",
    "DTSTAMP:" + stampUTC(new Date()),
    dtStart,
    dtEnd,
    "SUMMARY:" + icsEsc(ev.titel),
    ort ? "LOCATION:" + icsEsc(ort) : null,
    ev.beschreibung ? "DESCRIPTION:" + icsEsc(ev.beschreibung) : null,
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean).map(icsFold);
  return zeilen.join("\r\n");
}

// "In Google Kalender"-Link (Zeitzone Europe/Berlin über ctz)
export function googleLink(ev) {
  const [j, mo, t] = String(ev.datum).split("-").map(Number);
  const zeiten = parseZeiten(ev.uhrzeit);
  let dates;
  if (zeiten) {
    const f = (h, m) => `${j}${pad(mo)}${pad(t)}T${pad(h)}${pad(m)}00`;
    dates = f(zeiten.start.h, zeiten.start.m) + "/" + f(zeiten.ende.h, zeiten.ende.m);
  } else {
    const naechster = new Date(j, mo - 1, t + 1);
    dates = `${j}${pad(mo)}${pad(t)}/${naechster.getFullYear()}${pad(naechster.getMonth() + 1)}${pad(naechster.getDate())}`;
  }
  const ort = ortText(ev);
  const p = new URLSearchParams({ action: "TEMPLATE", text: ev.titel || "Veranstaltung", dates, ctz: "Europe/Berlin" });
  if (ev.beschreibung) p.set("details", ev.beschreibung);
  if (ort) p.set("location", ort);
  return "https://calendar.google.com/calendar/render?" + p.toString();
}

// ---------------------------------------------------------------------
// HTML-Bausteine (Inline-Styles, Buttons als Tabelle für Outlook)
// ---------------------------------------------------------------------
export const F = { text: "#1c2a4a", leise: "#5b6780", gold: "#f0a500", goldText: "#b07800", rot: "#a8344b", linie: "#e3e7ee", flaeche: "#f6f8fb" };

export function huelle(inhalt) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:${F.text};line-height:1.6;max-width:600px">${inhalt}</div>`;
}

export function knopf(href, text, art = "gold") {
  const stil = art === "rot"
    ? `background:#ffffff;border:2px solid ${F.rot};color:${F.rot}`
    : `background:${F.gold};border:2px solid ${F.gold};color:${F.text}`;
  const flaeche = art === "rot" ? "#ffffff" : F.gold;
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0"><tr>
    <td style="border-radius:999px;background:${flaeche}">
      <a href="${esc(href)}" style="${stil};display:inline-block;font-weight:700;font-size:15px;text-decoration:none;padding:12px 26px;border-radius:999px">${esc(text)}</a>
    </td></tr></table>`;
}

export function detailBox(ev, extraZeilen = []) {
  const maps = mapsLink(ev);
  const zeilen = [
    ["Datum", esc(datumLang(ev.datum))],
    ev.uhrzeit ? ["Uhrzeit", esc(ev.uhrzeit)] : null,
    ortText(ev) ? ["Ort", esc(ortText(ev)) + (maps ? ` · <a href="${esc(maps)}" style="color:${F.goldText}">Karte</a>` : "")] : null,
    ...extraZeilen,
  ].filter(Boolean);
  const reihen = zeilen.map(([k, v]) =>
    `<tr><td style="padding:4px 14px 4px 0;color:${F.leise};white-space:nowrap;vertical-align:top">${k}</td><td style="padding:4px 0">${v}</td></tr>`).join("");
  return `<div style="background:${F.flaeche};border:1px solid ${F.linie};border-radius:14px;padding:16px 18px;margin:18px 0">
    <div style="font-size:17px;font-weight:700;margin:0 0 8px">${esc(ev.titel)}</div>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="font-size:14.5px">${reihen}</table>
  </div>`;
}

export function klein(html) {
  return `<p style="font-size:13px;color:${F.leise}">${html}</p>`;
}

// ---------------------------------------------------------------------
// 1) Bestätigung der Anmeldung (ans Unternehmen)
// ---------------------------------------------------------------------
export function bestaetigungsMail({ ev, anmeldung, basis }) {
  const ort = ortText(ev) || "—";
  const personen = personenText(anmeldung.personen, anmeldung.begleitpersonen);
  const abmelden = anmeldung.abmelde_token ? abmeldeLink(basis, anmeldung.abmelde_token) : "";
  const google = googleLink(ev);

  const text = [
    "Hallo " + anmeldung.name + ",", "",
    "vielen Dank für eure Anmeldung! Hiermit bestätigen wir die Teilnahme von " + anmeldung.firma + " an folgender Veranstaltung:", "",
    "📌 " + ev.titel,
    "📅 Datum: " + datumLang(ev.datum) + (ev.uhrzeit ? "\n🕔 Uhrzeit: " + ev.uhrzeit : ""),
    "📍 Ort: " + ort,
    ev.beschreibung ? "\n" + ev.beschreibung : "",
    "",
    "👥 Angemeldete Personen: " + personen,
    "",
    "Den Termin könnt ihr direkt in euren Kalender übernehmen:",
    "• Die angehängte Datei „termin.ics“ mit einem Klick öffnen (Outlook, Apple Kalender, etc.).",
    "• Oder per Google Kalender: " + google,
    "",
    "Am Tag vor der Veranstaltung schicken wir euch noch eine kurze Erinnerung.",
    ...(abmelden ? ["", "Ihr könnt doch nicht teilnehmen? Hier könnt ihr euch wieder abmelden:", abmelden] : []),
    "",
    "Bei Fragen antwortet einfach auf diese E-Mail.", "",
    "Wir freuen uns auf euch!",
    "Euer NEST-Team",
  ].join("\n");

  const html = huelle(`
    <p>Hallo ${esc(anmeldung.name)},</p>
    <p>vielen Dank für eure Anmeldung! Hiermit bestätigen wir die Teilnahme von <strong>${esc(anmeldung.firma)}</strong> an folgender Veranstaltung:</p>
    ${detailBox(ev, [["Personen", esc(personen)]])}
    ${ev.beschreibung ? `<p style="white-space:pre-line">${esc(ev.beschreibung)}</p>` : ""}
    <p>Den Termin könnt ihr direkt in euren Kalender übernehmen: Öffnet die angehängte Datei „termin.ics“ (Outlook, Apple Kalender usw.) oder
      <a href="${esc(google)}" style="color:${F.goldText}">tragt ihn in den Google Kalender ein</a>.</p>
    <p>Am Tag vor der Veranstaltung schicken wir euch noch eine kurze Erinnerung.</p>
    ${abmelden ? klein(`Ihr könnt doch nicht teilnehmen? <a href="${esc(abmelden)}" style="color:${F.rot}">Hier könnt ihr euch wieder abmelden.</a>`) : ""}
    <p>Bei Fragen antwortet einfach auf diese E-Mail.</p>
    <p>Wir freuen uns auf euch!<br>Euer NEST-Team</p>`);

  return {
    subject: "Anmeldung bestätigt – " + ev.titel + " · " + datumKurz(ev.datum) + (ev.uhrzeit ? " · " + ev.uhrzeit : ""),
    text,
    html,
  };
}

// ---------------------------------------------------------------------
// 2) Erinnerung am Vortag (ans Unternehmen) – mit Abmelde-Button
// ---------------------------------------------------------------------
export function erinnerungsMail({ ev, anmeldung, basis }) {
  const personen = personenText(anmeldung.personen, anmeldung.begleitpersonen);
  const abmelden = abmeldeLink(basis, anmeldung.abmelde_token);
  const details = veranstaltungsLink(basis, ev);
  const maps = mapsLink(ev);

  const text = [
    "Hallo " + anmeldung.name + ",", "",
    "kleine Erinnerung: Morgen ist es so weit! Wir freuen uns auf " + anmeldung.firma + " bei:", "",
    "📌 " + ev.titel,
    "📅 " + datumLang(ev.datum),
    ev.uhrzeit ? "🕔 " + ev.uhrzeit : null,
    ortText(ev) ? "📍 " + ortText(ev) : null,
    maps ? "   Karte: " + maps : null,
    "👥 Angemeldet: " + personen,
    "",
    "Alle Details zur Veranstaltung: " + details,
    "",
    "Ihr könnt doch nicht dabei sein? Dann meldet euch bitte kurz ab, damit wir besser planen können:",
    abmelden,
    "",
    "Bei Fragen antwortet einfach auf diese E-Mail.", "",
    "Bis morgen!",
    "Euer NEST-Team",
  ].filter((z) => z !== null).join("\n");

  const html = huelle(`
    <p>Hallo ${esc(anmeldung.name)},</p>
    <p>kleine Erinnerung: <strong>Morgen ist es so weit!</strong> Wir freuen uns auf ${esc(anmeldung.firma)} bei:</p>
    ${detailBox(ev, [["Angemeldet", esc(personen)]])}
    <p><a href="${esc(details)}" style="color:${F.goldText}">Alle Details zur Veranstaltung</a></p>
    <p style="margin-top:26px"><strong>Ihr könnt doch nicht dabei sein?</strong><br>Dann meldet euch bitte kurz ab, damit wir besser planen können.</p>
    ${knopf(abmelden, "Von der Veranstaltung abmelden", "rot")}
    ${klein(`Falls der Button nicht funktioniert, kopiert diese Adresse in euren Browser:<br><a href="${esc(abmelden)}" style="color:${F.rot};word-break:break-all">${esc(abmelden)}</a>`)}
    <p>Bei Fragen antwortet einfach auf diese E-Mail.</p>
    <p>Bis morgen!<br>Euer NEST-Team</p>`);

  return {
    subject: "Erinnerung: morgen " + ev.titel + (ev.uhrzeit ? " · " + ev.uhrzeit : ""),
    text,
    html,
  };
}

// ---------------------------------------------------------------------
// 3) Abmeldung: Bestätigung ans Unternehmen und Info ans Team
// ---------------------------------------------------------------------
export function abmeldeBestaetigungsMail({ ev, anmeldung, basis }) {
  const wieder = veranstaltungsLink(basis, ev);
  const text = [
    "Hallo " + anmeldung.name + ",", "",
    "schade, dass es nicht klappt! Hiermit bestätigen wir die Abmeldung von " + anmeldung.firma + " von folgender Veranstaltung:", "",
    "📌 " + ev.titel,
    "📅 " + datumLang(ev.datum) + (ev.uhrzeit ? " · " + ev.uhrzeit : ""),
    "",
    "Falls ihr den Termin in euren Kalender übernommen habt, könnt ihr ihn dort löschen.",
    "",
    "Ihr wollt doch dabei sein? Hier könnt ihr euch erneut anmelden:",
    wieder,
    "",
    "Euer NEST-Team",
  ].join("\n");

  const html = huelle(`
    <p>Hallo ${esc(anmeldung.name)},</p>
    <p>schade, dass es nicht klappt! Hiermit bestätigen wir die Abmeldung von <strong>${esc(anmeldung.firma)}</strong> von folgender Veranstaltung:</p>
    ${detailBox(ev)}
    <p>Falls ihr den Termin in euren Kalender übernommen habt, könnt ihr ihn dort löschen.</p>
    ${klein(`Ihr wollt doch dabei sein? <a href="${esc(wieder)}" style="color:${F.goldText}">Hier könnt ihr euch erneut anmelden.</a>`)}
    <p>Euer NEST-Team</p>`);

  return { subject: "Abmeldung bestätigt – " + ev.titel + " · " + datumKurz(ev.datum), text, html };
}

export function abmeldeTeamMail({ ev, anmeldung, quelle }) {
  const wo = quelle === "portal" ? "Partner-Portal" : "Abmelde-Link aus der E-Mail";
  return {
    subject: "Abmeldung – " + anmeldung.firma + " · " + ev.titel + " · " + datumKurz(ev.datum),
    text: [
      "Ein Unternehmen hat sich von einer Veranstaltung abgemeldet:", "",
      "Veranstaltung: " + ev.titel,
      "Datum: " + datumLang(ev.datum) + (ev.uhrzeit ? " · " + ev.uhrzeit : ""),
      "Ort: " + (ortText(ev) || "—"), "",
      "Unternehmen: " + anmeldung.firma,
      "Ansprechpartner:in: " + anmeldung.name,
      "E-Mail: " + anmeldung.email,
      "Telefon: " + (anmeldung.telefon || "—"),
      "Personen: " + personenText(anmeldung.personen, anmeldung.begleitpersonen), "",
      "Abgemeldet über: " + wo,
      "Die Anmeldung bleibt im Admin-Bereich des Partner-Portals als „abgemeldet“ sichtbar.",
    ].join("\n"),
  };
}
