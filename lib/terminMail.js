/* Mails an Gäste rund um Beratungstermine (Tabelle "buchungen"):
   Bestätigung direkt nach der Buchung (/api/buchung) und Erinnerung am Vortag
   (/api/cron/erinnerungen).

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

/* Adressen der Standorte. Muss zu den data-adr-Angaben in
   content/terminbuchung.js passen. */
export const STANDORT_ADRESSEN = {
  Wuppertal: "Hochstraße 65, 42105 Wuppertal",
  Essen: "Kopstadtplatz 12, 45127 Essen",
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
  const erinnerung = buchung.whatsapp_erinnerung
    ? "Am Tag vor deinem Termin schicken wir dir eine kurze Erinnerung per E-Mail und per WhatsApp."
    : "Am Tag vor deinem Termin schicken wir dir eine kurze Erinnerung per E-Mail.";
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
    <p>${esc(erinnerung)}</p>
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
// 2) Erinnerung am Vortag
// ---------------------------------------------------------------------
export function buchungsErinnerungsMail({ buchung, basis }) {
  const termin = alsTermin(buchung);
  const absagen = absageLink(basis, buchung.absage_token);
  const ort = ortText(termin);
  const maps = mapsLink(termin);

  const text = [
    "Hallo " + buchung.name + ",", "",
    "morgen ist dein Termin in der NEST BildungsBar " + buchung.standort + ". Hier noch einmal alle Angaben:", "",
    "Datum: " + datumText(buchung),
    "Uhrzeit: " + buchung.uhrzeit,
    ort ? "Ort: " + ort : "Standort: " + buchung.standort,
    maps ? "Karte: " + maps : null,
    "",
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
    <p>morgen ist dein Termin in der NEST BildungsBar ${esc(buchung.standort)}. Hier noch einmal alle Angaben:</p>
    ${detailBox(termin)}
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
    subject: "Morgen um " + buchung.uhrzeit + ": dein Termin in der NEST BildungsBar " + buchung.standort,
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
