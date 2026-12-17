/* WhatsApp-Terminerinnerung über die WhatsApp Cloud API (Meta).

   Genutzt von:
   - app/terminbuchung/page.jsx   – blendet die Opt-in-Checkbox nur ein, wenn
                                     WhatsApp konfiguriert ist
   - app/api/buchung/route.js     – speichert den Wunsch (whatsapp_erinnerung)
   - app/api/cron/erinnerungen    – verschickt die Erinnerung drei Tage vorher
                                     (mit Button zum Absagen, lib/terminAbsage.js)
   - lib/warteliste.js            – Hinweis „Platz frei geworden“ an die
                                     Warteliste (eigenes Template, s. u.)

   Benötigte Umgebungsvariablen (Vercel → Settings → Environment Variables):
   WHATSAPP_TOKEN     dauerhaftes Access-Token (System-User im Meta Business Manager)
   WHATSAPP_PHONE_ID  Telefonnummern-ID aus dem WhatsApp-Manager
   WHATSAPP_TEMPLATE  Name eines GENEHMIGTEN Templates (Vorlage im README,
                      Abschnitt „Erinnerungen“): Text mit genau drei Variablen
                      {{1}} Vorname, {{2}} Datum und Uhrzeit, {{3}} Adresse des Standorts
                      und ein Button „Termin absagen“ vom Typ „Website aufrufen“
                      mit dynamischer URL https://nest-bildungsbar.de/termin-absagen/{{1}}
   WHATSAPP_LANG      Sprachcode des Templates (Standard: "de")
   WHATSAPP_ABSAGE_BUTTON
                      "aus", wenn das Template KEINEN Absage-Button hat
                      (sonst lehnt Meta die Nachricht ab: Parameter passen nicht)

   WHATSAPP_TEMPLATE_WARTELISTE
                      Name des genehmigten Templates für die Warteliste:
                      {{1}} Vorname, {{2}} Datum und Uhrzeit, {{3}} Standort und
                      ein Button „Termin buchen“ mit dynamischer URL
                      https://nest-bildungsbar.de/warteliste/termin/{{1}}
                      Fehlt es, bekommt die Warteliste nur E-Mails.

   Fehlt eine der ersten drei, ist WhatsApp aus: keine Checkbox, nur E-Mail. */

const GRAPH_URL = "https://graph.facebook.com/v20.0";
const TIMEOUT_MS = 15000;

/* Adressen für die Variable {{3}} („Du findest uns hier: …“). Bewusst
   eigene, kurze Schreibweise für WhatsApp; die Mails nutzen
   STANDORT_ADRESSEN in lib/terminMail.js. */
export const WHATSAPP_ADRESSEN = {
  Wuppertal: "Hochstraße 65, 42105 Wuppertal",
  Solingen: "coworkit, Grünewalder Str. 29-31, 42657 Solingen",
  Remscheid: "Gründerschmiede, Hindenburgstraße 10a, 42853 Remscheid",
  Essen: "Zeche Zollverein, Bullmannaue 18, 45327 Essen",
};

// Hat das Template den Button "Termin absagen" (Standard: ja)?
export function whatsappMitAbsageButton() {
  return !/^(aus|nein|false|0)$/i.test(String(process.env.WHATSAPP_ABSAGE_BUTTON || "").trim());
}

export function whatsappKonfiguriert() {
  return !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID && process.env.WHATSAPP_TEMPLATE);
}

/* Telefonnummer grob nach E.164 (ohne führendes +), deutsche Nummern ohne
   Ländervorwahl werden als +49 gelesen. Liefert "" bei unbrauchbarer Nummer. */
export function normTel(t) {
  let n = String(t || "").replace(/[^\d+]/g, "");
  if (!n) return "";
  if (n.startsWith("+")) n = n.slice(1);
  else if (n.startsWith("00")) n = n.slice(2);
  else if (n.startsWith("0")) n = "49" + n.slice(1);
  return /^\d{8,15}$/.test(n) ? n : "";
}

/* Meta lehnt leere Variablen und Variablen mit Zeilenumbruch, Tab oder mehr
   als vier Leerzeichen am Stück ab. */
function variable(v, ersatz) {
  const t = String(v == null ? "" : v).replace(/\s+/g, " ").trim();
  return t || ersatz;
}

/* Schickt das Erinnerungs-Template:
     {{1}} Vorname          z. B. "Lena"
     {{2}} Datum + Uhrzeit  z. B. "Samstag, 19. Dezember um 17:00 Uhr"
     {{3}} Adresse          z. B. "Hochstraße 65, 42105 Wuppertal"
   `absageToken` ist der dynamische Teil der Button-URL (…/termin-absagen/<token>).
   Gibt true zurück, wenn Meta die Nachricht angenommen hat. */
export async function sendeWhatsAppErinnerung(tel, { vorname, wann, adresse } = {}, { absageToken, buchungId } = {}) {
  const wer = buchungId ? " (Buchung " + buchungId + ")" : "";
  if (!variable(wann)) {
    console.warn("WhatsApp-Erinnerung nicht verschickt" + wer + ": Datum/Uhrzeit fehlt.");
    return false;
  }
  if (whatsappMitAbsageButton() && !absageToken) {
    console.warn("WhatsApp-Erinnerung nicht verschickt" + wer + ": Absage-Link fehlt (Spalte absage_token?).");
    return false;
  }
  return sendeTemplate(tel, {
    template: process.env.WHATSAPP_TEMPLATE,
    variablen: [variable(vorname, "du"), variable(wann), variable(adresse, "NEST BildungsBar")],
    buttonSuffix: whatsappMitAbsageButton() ? String(absageToken) : null,
    was: "WhatsApp-Erinnerung" + wer,
  });
}

// Ist das Template für die Warteliste eingerichtet?
export function whatsappWartelisteKonfiguriert() {
  return whatsappKonfiguriert() && !!process.env.WHATSAPP_TEMPLATE_WARTELISTE;
}

/* Schickt das Warteliste-Template („Platz frei geworden“):
     {{1}} Vorname          z. B. "Lena"
     {{2}} Datum + Uhrzeit  z. B. "Samstag, 19. Dezember um 17:00 Uhr"
     {{3}} Standort         z. B. "Wuppertal"
   `hinweisId` ist der dynamische Teil der Button-URL (…/warteliste/termin/<id>). */
export async function sendeWhatsAppWarteliste(tel, { vorname, wann, standort } = {}, { hinweisId } = {}) {
  if (!whatsappWartelisteKonfiguriert()) return false;
  const was = "WhatsApp an Warteliste" + (hinweisId ? " (Hinweis " + hinweisId + ")" : "");
  if (!variable(wann) || !hinweisId) {
    console.warn(was + " nicht verschickt: Termin oder Link fehlt.");
    return false;
  }
  return sendeTemplate(tel, {
    template: process.env.WHATSAPP_TEMPLATE_WARTELISTE,
    variablen: [variable(vorname, "du"), variable(wann), variable(standort, "NEST BildungsBar")],
    buttonSuffix: String(hinweisId),
    was,
  });
}

/* Gemeinsamer Versand eines Templates mit Text-Variablen und optional einem
   URL-Button mit dynamischem Teil. true, wenn Meta die Nachricht annimmt. */
async function sendeTemplate(tel, { template, variablen, buttonSuffix, was }) {
  const to = normTel(tel);
  if (!whatsappKonfiguriert() || !template) return false;
  if (!to) {
    console.warn(was + " nicht verschickt: Telefonnummer unbrauchbar.");
    return false;
  }
  const components = [{ type: "body", parameters: variablen.map((text) => ({ type: "text", text })) }];
  if (buttonSuffix) {
    components.push({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: buttonSuffix }] });
  }
  try {
    const res = await fetch(`${GRAPH_URL}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.WHATSAPP_TOKEN, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: template,
          language: { code: process.env.WHATSAPP_LANG || "de" },
          components,
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      // Häufige Ursachen: Token abgelaufen (401), Template nicht genehmigt oder
      // Variablenanzahl passt nicht (400), Nummer hat kein WhatsApp.
      const daten = await res.json().catch(() => ({}));
      console.warn(was + " fehlgeschlagen (" + res.status + "): " +
        (daten?.error?.message || "unbekannt") + (daten?.error?.error_data?.details ? " – " + daten.error.error_data.details : ""));
    }
    return res.ok;
  } catch (e) {
    console.warn(was + " nicht zugestellt: " + (e?.message || "unbekannt"));
    return false;
  }
}
