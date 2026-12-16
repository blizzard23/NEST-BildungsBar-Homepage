/* Einen Beratungstermin anlegen (Tabelle "buchungen"): Sperren und
   Kapazität prüfen, speichern, Team und Gast per Mail informieren.

   Genutzt vom Buchungsformular (/api/buchung) und vom Buchungs-Button aus
   dem Warteliste-Hinweis (/api/warteliste/buchen). */

import { randomUUID } from "crypto";
import { sendeMail, mailKonfiguriert, absender, empfaengerTeam } from "@/lib/mailer";
import { buchungsBestaetigungsMail } from "@/lib/terminMail";
import { KAPAZITAET, sperrGrund, freiePlaetze } from "@/lib/terminRegeln";
import { alsGebuchtMarkieren } from "@/lib/warteliste";

const IST_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* buchung: { standort, datum, datum_text, uhrzeit, name, email, telefon,
              schule, nachricht, whatsapp_erinnerung }
   clients: { sb (anon, für INSERT laut RLS), admin (Service-Role) }
   Optionen: basis (für Links in Mails), adresse (Zusatz für die Team-Mail),
             warteliste ({ hinweisId, eintragId } bei Buchung über die Warteliste)

   Antwort: { ok, status, error?, stored, mailed, buchung } */
export async function bucheTermin(buchung, { sb, admin }, { basis, adresse, warteliste } = {}) {
  const b = {
    ...buchung,
    // Schlüssel für den Absage-Link (lib/terminAbsage.js). Hier erzeugt, weil
    // die Bestätigungsmail ihn braucht und Besucher die Tabelle nicht lesen dürfen.
    absage_token: randomUUID(),
  };

  const sperre = sperrGrund(b.standort, b.datum);
  if (sperre) return { ok: false, status: 409, error: sperre };

  // Kapazität prüfen (abgesagte Termine geben den Platz frei, reservierte
  // Plätze aus lib/terminReserviert.js zählen mit). Konnte nicht gezählt
  // werden, wird trotzdem gebucht – lieber ein Platz zu viel als keine Buchung.
  if (KAPAZITAET[b.standort] && b.datum) {
    const frei = await freiePlaetze({ admin, sb }, b.standort, b.datum);
    if (frei === 0) return { ok: false, status: 409, error: "ausgebucht" };
  }

  // 1) Speichern: bevorzugt über den anon-Client (RLS erlaubt öffentliches
  //    INSERT), sonst mit dem Service-Role-Client
  let stored = false, mailed = false;
  const db = sb || admin;
  if (db) {
    let { error } = await db.from("buchungen").insert(b);
    // Spalten für Absage-Link/WhatsApp noch nicht angelegt (supabase/buchungen.sql)?
    // Dann die Buchung ohne sie speichern, statt sie zu verlieren.
    if (error && /absage_token|whatsapp_erinnerung/.test(error.message || "")) {
      console.warn("buchungen: Spalten absage_token/whatsapp_erinnerung fehlen – Buchung ohne gespeichert.");
      const { absage_token, whatsapp_erinnerung, ...ohne } = b; // eslint-disable-line no-unused-vars
      ({ error } = await db.from("buchungen").insert(ohne));
      if (!error) { b.absage_token = null; b.whatsapp_erinnerung = false; }
    }
    if (error) console.error("Buchung nicht gespeichert:", error.message);
    stored = !error;
  }
  // Ohne gespeicherte Buchung führt der Absage-Link ins Leere
  if (!stored) b.absage_token = null;

  // 2) Wer auf der Warteliste stand, ist jetzt versorgt
  if (stored && admin) {
    await alsGebuchtMarkieren(admin, { email: b.email, standort: b.standort, ...(warteliste || {}) })
      .catch((e) => console.warn("Warteliste nicht aktualisiert:", e?.message || e));
  }

  // 3) E-Mails (optional, wenn ein Versandweg konfiguriert ist)
  if (mailKonfiguriert()) {
    try {
      const text = [
        warteliste ? "Neue Terminbuchung über die Warteliste (Platz-frei-Hinweis):" : "Neue Terminbuchung über die Website:", "",
        "Standort: " + b.standort + (adresse ? " (" + adresse + ")" : ""),
        "Datum: " + (b.datum_text || b.datum || "—"),
        "Uhrzeit: " + b.uhrzeit, "",
        "Name: " + b.name,
        "E-Mail: " + (b.email || "—"),
        "Telefon: " + (b.telefon || "—"),
        "WhatsApp-Erinnerung: " + (b.whatsapp_erinnerung ? "ja" : "nein"),
        "Schule/Klasse: " + (b.schule || "—"), "",
        "Nachricht: " + (b.nachricht || "—"),
      ].join("\n");
      const von = absender("NEST BildungsBar");
      const wann = (b.datum_text || b.datum) + " um " + b.uhrzeit;

      // a) Benachrichtigung ans NEST-Team
      await sendeMail({
        from: von,
        to: empfaengerTeam(),
        replyTo: IST_EMAIL.test(b.email || "") ? b.email : undefined,
        subject: (warteliste ? "Terminbuchung (Warteliste) – " : "Terminbuchung – ") + b.standort + " · " + wann,
        text,
      });

      // b) Bestätigung an die buchende Person – mit Kalenderanhang. Antworten
      //    (z. B. Absagen) gehen per Reply-To ans Team, nicht an die
      //    Absenderadresse (die ist bei Resend meist eine noreply-Adresse).
      if (IST_EMAIL.test(b.email || "")) {
        const mail = buchungsBestaetigungsMail({ buchung: b, basis });
        await sendeMail({
          from: von,
          to: b.email,
          replyTo: empfaengerTeam(),
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          ...(mail.ics ? {
            icalEvent: { method: "PUBLISH", filename: "termin.ics", content: mail.ics },
            attachments: [{ filename: "termin.ics", content: mail.ics, contentType: "text/calendar; charset=utf-8; method=PUBLISH" }],
          } : {}),
        });
      }
      mailed = true;
    } catch (e) { mailed = false; }
  }

  if (!stored && !mailed) {
    return { ok: false, status: 502, error: "Weder Speichern noch Mailversand möglich", stored, mailed, buchung: b };
  }
  return { ok: true, status: 200, stored, mailed, buchung: b };
}
