/* Mails an Gäste rund um Beratungstermine (Tabelle "buchungen"):
   Bestätigung direkt nach der Buchung (/api/buchung) und Erinnerung drei Tage
   vorher (/api/cron/erinnerungen, ERINNERUNG_TAGE_VORHER).

   Beide Mails kommen als Text und als HTML, mit vollständiger Adresse des
   Standorts, Kontaktdaten und Impressum im Fuß. Antworten gehen per Reply-To
   ans Team (siehe Aufrufer), nicht an die Absenderadresse. Das alles hilft,
   dass die Mails nicht im Spam landen: Kurze Mails ohne Absenderangaben, mit
   vielen Emojis und einem allgemeinen Betreff wie "Erinnerung: Dein Termin
   morgen" sehen für Spamfilter aus wie typische Phishing-Mails.

   Bestätigung und Erinnerung enthalten den persönlichen Absage-Link
   (/termin-absagen/<token>, lib/terminAbsage.js). */

import { randomUUID } from "crypto";
import { esc, datumLang, ortText, mapsLink, baueIcs, googleLink, F, huelle, knopf, detailBox, klein } from "@/lib/veranstaltungMail";
import { absageLink } from "@/lib/terminAbsage";
import { heuteBerlin } from "@/lib/terminRegeln";

/* Die Erinnerung geht so viele Tage vor dem Termin raus (Cron täglich um
   17 Uhr). Wer kurzfristiger bucht, wird am Folgetag der Buchung erinnert,
   wer erst für morgen bucht, gar nicht mehr. */
export const ERINNERUNG_TAGE_VORHER = 3;

// Tage von heute (Berlin) bis zum Termin, null ohne Datum
export function tageBis(datum) {
  if (!IST_ISO.test(String(datum || "").slice(0, 10))) return null;
  const utc = (iso) => { const [j, m, t] = iso.split("-").map(Number); return Date.UTC(j, m - 1, t); };
  return Math.round((utc(String(datum).slice(0, 10)) - utc(heuteBerlin())) / 864e5);
}

// "morgen", "übermorgen", "in 3 Tagen"
export function wannRelativ(datum) {
  const n = tageBis(datum);
  if (n === null || n < 0) return "bald";
  if (n === 0) return "heute";
  if (n === 1) return "morgen";
  if (n === 2) return "übermorgen";
  return "in " + n + " Tagen";
}

/* "Samstag, 19. Dezember um 17:00 Uhr" – Datum ohne Jahr plus Uhrzeit,
   z. B. für die WhatsApp-Vorlagen */
export function terminKurz(buchung) {
  const datum = IST_ISO.test(String(buchung.datum || "")) ? datumLang(buchung.datum).replace(/ \d{4}$/, "")
    : String(buchung.datum_text || buchung.datum || "").trim();
  const zeit = String(buchung.uhrzeit || "").trim();
  return [datum, zeit].filter(Boolean).join(" um ");
}

/* Adressen der Standorte. Muss zu den data-adr-Angaben in
   content/terminbuchung.js passen. */
export const STANDORT_ADRESSEN = {
  Wuppertal: "Hochstraße 65, 42105 Wuppertal",
  Essen: "Bullmannaue 18, 45327 Essen (Zeche Zollverein)",
  Solingen: "Grünewalder Straße 29-31, 42657 Solingen (im Gründerzentrum)",
  Remscheid: "Hindenburgstraße 10a, 42853 Remscheid (in der Gründerschmiede)",
};

const KONTAKT = {
  firma: "NEST GmbH",
  anschrift: "Hochstraße 65, 42105 Wuppertal",
  email: "info@nest-bildungsbar.de",
  telefon: "0176 419 334 96",
  telefonLink: "tel:017641933496",
};

// Beratungstermine sind im Kalender mit einer Stunde eingetragen.
const DAUER_MIN = 60;

const IST_ISO = /^\d{4}-\d{2}-\d{2}$/;

function pad(n) { return String(n).padStart(2, "0"); }

/* Buchung -> "Veranstaltung" im Format, das die gemeinsamen Bausteine
   (detailBox, baueIcs, googleLink) erwarten. */
function alsTermin(buchung) {
  const standort = String(buchung.standort || "").trim();
  return {
    id: "buchung-" + (buchung.id || randomUUID()),
    titel: "Dein Termin in der NEST BildungsBar " + standort,
    datum: buchung.datum,
    uhrzeit: buchung.uhrzeit,
    adresse: STANDORT_ADRESSEN[standort] || String(buchung.adresse || "").trim(),
    ort: standort,
  };
}

function datumText(buchung) {
  return IST_ISO.test(buchung.datum || "") ? datumLang(buchung.datum) : (buchung.datum_text || buchung.datum || "");
}

// Start-Uhrzeit "17:00" aus "17:00 Uhr" (oder null)
function startZeit(uhrzeit) {
  const m = String(uhrzeit || "").match(/(\d{1,2})[:.](\d{2})/);
  return m ? pad(Number(m[1])) + ":" + m[2] : null;
}

/* Für .ics und Google Kalender: Start und Ende ("17:00–18:00"), damit der
   Termin nicht mit der Standarddauer von zwei Stunden eingetragen wird. */
function kalenderTermin(termin, buchung) {
  const start = startZeit(buchung.uhrzeit);
  if (!start) return termin;
  const [h, m] = start.split(":").map(Number);
  const ende = h * 60 + m + DAUER_MIN;
  return {
    ...termin,
    titel: "Termin NEST BildungsBar " + termin.ort,
    uhrzeit: start + "–" + pad(Math.floor(ende / 60) % 24) + ":" + pad(ende % 60),
    beschreibung: "Fragen oder Terminänderung: " + KONTAKT.email + " · " + KONTAKT.telefon,
  };
}

function fussText(basis) {
  return [
    "--",
    "NEST BildungsBar · " + KONTAKT.firma + " · " + KONTAKT.anschrift,
    KONTAKT.email + " · " + KONTAKT.telefon,
    "Impressum: " + basis + "/impressum",
  ].join("\n");
}

function fussHtml(basis) {
  return `<div style="border-top:1px solid ${F.linie};margin-top:28px;padding-top:12px;font-size:12.5px;color:${F.leise};line-height:1.5">
    NEST BildungsBar · ${esc(KONTAKT.firma)} · ${esc(KONTAKT.anschrift)}<br>
    <a href="mailto:${esc(KONTAKT.email)}" style="color:${F.leise}">${esc(KONTAKT.email)}</a> ·
    <a href="${esc(KONTAKT.telefonLink)}" style="color:${F.leise}">${esc(KONTAKT.telefon)}</a> ·
    <a href="${esc(basis + "/impressum")}" style="color:${F.leise}">Impressum</a>
  </div>`;
}

// ---------------------------------------------------------------------
// 1) Bestätigung direkt nach der Buchung (mit Kalenderanhang)
// ---------------------------------------------------------------------
export function buchungsBestaetigungsMail({ buchung, basis }) {
  const termin = alsTermin(buchung);
  const absagen = absageLink(basis, buchung.absage_token);
  // Wer erst für morgen bucht, bekommt keine Erinnerung mehr (siehe oben)
  const vorlauf = tageBis(buchung.datum);
  const wege = buchung.whatsapp_erinnerung ? "per E-Mail und per WhatsApp" : "per E-Mail";
  const erinnerung = vorlauf !== null && vorlauf <= 1 ? null
    : vorlauf !== null && vorlauf <= ERINNERUNG_TAGE_VORHER
      ? "Vor deinem Termin schicken wir dir noch eine kurze Erinnerung " + wege + "."
      : "Drei Tage vor deinem Termin schicken wir dir eine kurze Erinnerung " + wege + ".";
  const datum = datumText(buchung);
  const ort = ortText(termin);
  const maps = mapsLink(termin);
  const kalender = IST_ISO.test(buchung.datum || "") ? kalenderTermin(termin, buchung) : null;
  const google = kalender ? googleLink(kalender) : null;

  const text = [
    "Hallo " + buchung.name + ",", "",
    "dein Termin in der NEST BildungsBar ist gebucht:", "",
    "Datum: " + datum,
    "Uhrzeit: " + buchung.uhrzeit,
    ort ? "Ort: " + ort : "Standort: " + buchung.standort,
    maps ? "Karte: " + maps : null,
    "",
    kalender ? "Den Termin kannst du direkt in deinen Kalender übernehmen: Öffne die angehängte Datei „termin.ics“ oder nutze den Google Kalender:" : null,
    google,
    kalender ? "" : null,
    erinnerung,
    absagen
      ? "Falls dir etwas dazwischenkommt, kannst du den Termin hier mit einem Klick absagen: " + absagen
      : null,
    absagen
      ? "Oder antworte einfach auf diese E-Mail bzw. ruf uns an: " + KONTAKT.telefon + "."
      : "Falls dir etwas dazwischenkommt, antworte einfach auf diese E-Mail oder ruf uns an: " + KONTAKT.telefon + ".",
    "",
    "Wir freuen uns auf dich!",
    "Dein NEST-Team", "",
    fussText(basis),
  ].filter((z) => z !== null).join("\n");

  const html = huelle(`
    <p>Hallo ${esc(buchung.name)},</p>
    <p>dein Termin in der NEST BildungsBar ist gebucht:</p>
    ${detailBox(termin)}
    ${kalender ? `<p>Den Termin kannst du direkt in deinen Kalender übernehmen: Öffne die angehängte Datei „termin.ics“ oder
      <a href="${esc(google)}" style="color:${F.goldText}">trag ihn in den Google Kalender ein</a>.</p>` : ""}
    ${erinnerung ? `<p>${esc(erinnerung)}</p>` : ""}
    ${absagen
      ? `<p>Falls dir etwas dazwischenkommt, kannst du den Termin
      <a href="${esc(absagen)}" style="color:${F.goldText}">hier mit einem Klick absagen</a>.
      Oder antworte einfach auf diese E-Mail bzw. ruf uns an:
      <a href="${esc(KONTAKT.telefonLink)}" style="color:${F.goldText}">${esc(KONTAKT.telefon)}</a>.</p>`
      : `<p>Falls dir etwas dazwischenkommt, antworte einfach auf diese E-Mail oder ruf uns an:
      <a href="${esc(KONTAKT.telefonLink)}" style="color:${F.goldText}">${esc(KONTAKT.telefon)}</a>.</p>`}
    <p>Wir freuen uns auf dich!<br>Dein NEST-Team</p>
    ${fussHtml(basis)}`);

  return {
    subject: "Dein Termin ist gebucht: " + datum + " um " + buchung.uhrzeit + " in " + buchung.standort,
    text,
    html,
    ics: kalender ? baueIcs(kalender) : null,
  };
}

// ---------------------------------------------------------------------
// 2) Erinnerung ein paar Tage vorher (ERINNERUNG_TAGE_VORHER)
// ---------------------------------------------------------------------
export function buchungsErinnerungsMail({ buchung, basis }) {
  const termin = alsTermin(buchung);
  const absagen = absageLink(basis, buchung.absage_token);
  const ort = ortText(termin);
  const maps = mapsLink(termin);
  const wann = wannRelativ(buchung.datum);
  const einleitung = wann.charAt(0).toUpperCase() + wann.slice(1) + " ist dein Termin in der NEST BildungsBar " +
    buchung.standort + ". Hier noch einmal alle Angaben:";
  const unterlagen = "Bring gern alles mit, was du schon vorbereitet hast – zum Beispiel deinen Lebenslauf, " +
    "Zeugnisse oder Praktikumsbescheinigungen. Dann können wir direkt loslegen.";

  const text = [
    "Hallo " + buchung.name + ",", "",
    einleitung, "",
    "Datum: " + datumText(buchung),
    "Uhrzeit: " + buchung.uhrzeit,
    ort ? "Ort: " + ort : "Standort: " + buchung.standort,
    maps ? "Karte: " + maps : null,
    "",
    unterlagen, "",
    absagen
      ? "Du kannst doch nicht kommen? Dann sag den Termin bitte kurz ab, damit wir den Platz an jemand anderen vergeben können. Das geht mit einem Klick:"
      : "Du kannst doch nicht kommen? Dann gib uns bitte kurz Bescheid, damit wir den Platz an jemand anderen vergeben können. Antworte dafür einfach auf diese E-Mail oder ruf uns an: " + KONTAKT.telefon + ".",
    absagen,
    absagen ? "Oder antworte einfach auf diese E-Mail bzw. ruf uns an: " + KONTAKT.telefon + "." : null,
    "",
    "Wir freuen uns auf dich!",
    "Dein NEST-Team", "",
    "Du bekommst diese E-Mail, weil du auf nest-bildungsbar.de einen Termin gebucht hast.", "",
    fussText(basis),
  ].filter((z) => z !== null).join("\n");

  const html = huelle(`
    <p>Hallo ${esc(buchung.name)},</p>
    <p>${esc(einleitung)}</p>
    ${detailBox(termin)}
    <p>${esc(unterlagen)}</p>
    ${absagen
      ? `<p style="margin-top:26px"><strong>Du kannst doch nicht kommen?</strong><br>Dann sag den Termin bitte kurz ab, damit wir den Platz an jemand anderen vergeben können.</p>
    ${knopf(absagen, "Termin absagen", "rot")}
    <p>Oder antworte einfach auf diese E-Mail bzw. ruf uns an:
      <a href="${esc(KONTAKT.telefonLink)}" style="color:${F.goldText}">${esc(KONTAKT.telefon)}</a>.</p>`
      : `<p><strong>Du kannst doch nicht kommen?</strong> Dann gib uns bitte kurz Bescheid, damit wir den Platz an jemand anderen vergeben können.
      Antworte dafür einfach auf diese E-Mail oder ruf uns an:
      <a href="${esc(KONTAKT.telefonLink)}" style="color:${F.goldText}">${esc(KONTAKT.telefon)}</a>.</p>`}
    <p>Wir freuen uns auf dich!<br>Dein NEST-Team</p>
    ${klein("Du bekommst diese E-Mail, weil du auf nest-bildungsbar.de einen Termin gebucht hast.")}
    ${fussHtml(basis)}`);

  return {
    subject: "Dein Termin in der NEST BildungsBar " + buchung.standort + ": " + datumText(buchung) + " um " + buchung.uhrzeit,
    text,
    html,
  };
}

// ---------------------------------------------------------------------
// 3) Absage über den Link: Bestätigung an den Gast, Info ans Team
// ---------------------------------------------------------------------
export function buchungsAbsageMail({ buchung, basis }) {
  const termin = alsTermin(buchung);
  const neu = basis + "/terminbuchung";
  const text = [
    "Hallo " + buchung.name + ",", "",
    "schade, dass es nicht klappt! Hiermit bestätigen wir die Absage deines Termins:", "",
    "Datum: " + datumText(buchung),
    "Uhrzeit: " + buchung.uhrzeit,
    "Standort: " + buchung.standort,
    "",
    "Falls du den Termin in deinen Kalender übernommen hast, kannst du ihn dort löschen.", "",
    "Du möchtest einen neuen Termin? Den kannst du jederzeit hier buchen:",
    neu, "",
    "Dein NEST-Team", "",
    fussText(basis),
  ].join("\n");

  const html = huelle(`
    <p>Hallo ${esc(buchung.name)},</p>
    <p>schade, dass es nicht klappt! Hiermit bestätigen wir die Absage deines Termins:</p>
    ${detailBox(termin)}
    <p>Falls du den Termin in deinen Kalender übernommen hast, kannst du ihn dort löschen.</p>
    ${knopf(neu, "Neuen Termin buchen")}
    <p>Dein NEST-Team</p>
    ${fussHtml(basis)}`);

  return {
    subject: "Absage bestätigt: dein Termin am " + datumText(buchung) + " in " + buchung.standort,
    text,
    html,
  };
}

export function buchungsAbsageTeamMail({ buchung }) {
  const wann = datumText(buchung) + " um " + buchung.uhrzeit;
  return {
    subject: "Absage – " + buchung.standort + " · " + wann + " · " + buchung.name,
    text: [
      "Ein Gast hat seinen Beratungstermin über den Absage-Link abgesagt:", "",
      "Standort: " + buchung.standort,
      "Datum: " + datumText(buchung),
      "Uhrzeit: " + buchung.uhrzeit, "",
      "Name: " + buchung.name,
      "E-Mail: " + (buchung.email || "—"),
      "Telefon: " + (buchung.telefon || "—"),
      "Schule/Klasse: " + (buchung.schule || "—"), "",
      "Der Platz ist auf der Website wieder frei. Im Partner-Portal steht die Buchung als „abgesagt“.",
    ].join("\n"),
  };
}

// ---------------------------------------------------------------------
// 4) Warteliste (lib/warteliste.js)
// ---------------------------------------------------------------------
function orteText(standorte) {
  const l = (standorte || []).filter(Boolean);
  return l.length > 1 ? l.slice(0, -1).join(", ") + " oder " + l[l.length - 1] : (l[0] || "");
}

// a) Bestätigung an den Gast nach dem Eintragen
export function wartelisteBestaetigungsMail({ eintrag, basis, abmelden, gueltigBis }) {
  const orte = orteText(eintrag.standorte);
  const wege = eintrag.whatsapp ? "eine E-Mail und eine WhatsApp" : "eine E-Mail";
  const buchen = basis + "/terminbuchung";
  const bis = gueltigBis ? datumLang(gueltigBis) : null;

  const text = [
    "Hallo " + eintrag.name + ",", "",
    "du stehst jetzt auf unserer Warteliste für einen Beratungstermin in " + orte + ".", "",
    "Sobald dort ein Platz frei wird, schicken wir dir " + wege + " mit einem Button, über den du den Termin direkt buchen kannst. " +
      "Wer zuerst bucht, bekommt den Platz – es lohnt sich also, schnell zu sein.", "",
    bis ? "Dein Eintrag gilt bis " + bis + "." : null,
    "Du findest selbst einen passenden Termin? Dann buch ihn einfach hier, wir nehmen dich danach automatisch von der Warteliste:",
    buchen, "",
    "Du brauchst keinen Termin mehr? Dann trag dich hier aus:",
    abmelden, "",
    "Dein NEST-Team", "",
    fussText(basis),
  ].filter((z) => z !== null).join("\n");

  const html = huelle(`
    <p>Hallo ${esc(eintrag.name)},</p>
    <p>du stehst jetzt auf unserer <strong>Warteliste</strong> für einen Beratungstermin in <strong>${esc(orte)}</strong>.</p>
    <p>Sobald dort ein Platz frei wird, schicken wir dir ${esc(wege)} mit einem Button, über den du den Termin direkt buchen kannst.
      Wer zuerst bucht, bekommt den Platz – es lohnt sich also, schnell zu sein.</p>
    ${bis ? `<p>Dein Eintrag gilt bis ${esc(bis)}.</p>` : ""}
    <p>Du findest selbst einen passenden Termin? Dann
      <a href="${esc(buchen)}" style="color:${F.goldText}">buch ihn einfach hier</a>,
      wir nehmen dich danach automatisch von der Warteliste.</p>
    <p>Dein NEST-Team</p>
    ${klein(`Du brauchst keinen Termin mehr? <a href="${esc(abmelden)}" style="color:${F.leise}">Von der Warteliste austragen</a>`)}
    ${fussHtml(basis)}`);

  return { subject: "Du stehst auf der Warteliste der NEST BildungsBar (" + orte + ")", text, html };
}

// b) Info ans Team
export function wartelisteTeamMail({ eintrag, aktualisiert }) {
  return {
    subject: (aktualisiert ? "Warteliste aktualisiert – " : "Neu auf der Warteliste – ") +
      (eintrag.standorte || []).join(", ") + " · " + eintrag.name,
    text: [
      aktualisiert
        ? "Ein Gast, der schon auf der Warteliste stand, hat sich erneut eingetragen (Eintrag aktualisiert):"
        : "Ein Gast hat sich auf der Website auf die Warteliste gesetzt:", "",
      "Standorte: " + (eintrag.standorte || []).join(", "),
      "Name: " + eintrag.name,
      "E-Mail: " + eintrag.email,
      "Telefon: " + (eintrag.telefon || "—"),
      "Hinweis per WhatsApp: " + (eintrag.whatsapp ? "ja" : "nein"), "",
      eintrag.nachricht || "(keine weiteren Angaben)", "",
      "Wird an einem dieser Standorte ein gebuchter Platz frei, bekommt der Gast automatisch eine Nachricht mit Buchungs-Button.",
      "Alle Einträge stehen im Partner-Portal unter „Buchungen“ → „Warteliste“.",
    ].join("\n"),
  };
}

// c) „Platz frei geworden“ an den Gast
export function wartelistePlatzFreiMail({ eintrag, termin, basis, buchenLink, abmelden }) {
  const buchung = { ...termin, name: eintrag.name };
  const t = alsTermin(buchung);
  t.titel = "Freier Termin in der NEST BildungsBar " + termin.standort;
  const datum = datumText(buchung);

  const text = [
    "Hallo " + eintrag.name + ",", "",
    "gute Nachrichten: In der NEST BildungsBar " + termin.standort + " ist ein Platz frei geworden.", "",
    "Datum: " + datum,
    "Uhrzeit: " + termin.uhrzeit,
    "Ort: " + (ortText(t) || termin.standort), "",
    "Hier kannst du den Termin mit einem Klick buchen:",
    buchenLink, "",
    "Wir haben mehrere Personen von der Warteliste informiert. Wer zuerst bucht, bekommt den Platz.",
    "Der Termin passt dir nicht? Dann musst du nichts tun, du bleibst auf der Warteliste.", "",
    "Dein NEST-Team", "",
    "Du brauchst keinen Termin mehr? Hier trägst du dich aus: " + abmelden, "",
    fussText(basis),
  ].join("\n");

  const html = huelle(`
    <p>Hallo ${esc(eintrag.name)},</p>
    <p><strong>gute Nachrichten:</strong> In der NEST BildungsBar ${esc(termin.standort)} ist ein Platz frei geworden.</p>
    ${detailBox(t)}
    ${knopf(buchenLink, "Jetzt Termin buchen")}
    <p>Wir haben mehrere Personen von der Warteliste informiert. Wer zuerst bucht, bekommt den Platz.</p>
    <p>Der Termin passt dir nicht? Dann musst du nichts tun, du bleibst auf der Warteliste.</p>
    <p>Dein NEST-Team</p>
    ${klein(`Du bekommst diese E-Mail, weil du dich auf nest-bildungsbar.de auf die Warteliste gesetzt hast.
      <a href="${esc(abmelden)}" style="color:${F.leise}">Von der Warteliste austragen</a>`)}
    ${fussHtml(basis)}`);

  return {
    subject: "Platz frei: " + datum + " um " + termin.uhrzeit + " in " + termin.standort,
    text,
    html,
  };
}
