/* WhatsApp-Terminerinnerung über die WhatsApp Cloud API (Meta).

   Genutzt von:
   - app/terminbuchung/page.jsx   – blendet die Opt-in-Checkbox nur ein, wenn
                                     WhatsApp konfiguriert ist
   - app/api/buchung/route.js     – speichert den Wunsch (whatsapp_erinnerung)
   - app/api/cron/erinnerungen    – verschickt die Erinnerung am Vortag
                                     (mit Button zum Absagen, lib/terminAbsage.js)

   Benötigte Umgebungsvariablen (Vercel → Settings → Environment Variables):
   WHATSAPP_TOKEN     dauerhaftes Access-Token (System-User im Meta Business Manager)
   WHATSAPP_PHONE_ID  Telefonnummern-ID aus dem WhatsApp-Manager
   WHATSAPP_TEMPLATE  Name eines GENEHMIGTEN Templates (Vorlage im README,
                      Abschnitt „Erinnerungen“): Text mit genau drei Variablen
                      {{1}} Vorname, {{2}} Uhrzeit, {{3}} Adresse des Standorts
                      und ein Button „Termin absagen“ vom Typ „Website aufrufen“
                      mit dynamischer URL https://nest-bildungsbar.de/termin-absagen/{{1}}
   WHATSAPP_LANG      Sprachcode des Templates (Standard: "de")
   WHATSAPP_ABSAGE_BUTTON
                      "aus", wenn das Template KEINEN Absage-Button hat
                      (sonst lehnt Meta die Nachricht ab: Parameter passen nicht)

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
  Essen: "Kopstadtpl. 12, 45127 Essen",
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
     {{2}} Uhrzeit          z. B. "17:00 Uhr"
     {{3}} Adresse          z. B. "Hochstraße 65, 42105 Wuppertal"
   `absageToken` ist der dynamische Teil der Button-URL (…/termin-absagen/<token>).
   Gibt true zurück, wenn Meta die Nachricht angenommen hat. */
export async function sendeWhatsAppErinnerung(tel, { vorname, uhrzeit, adresse } = {}, { absageToken, buchungId } = {}) {
  const to = normTel(tel);
  const wer = buchungId ? " (Buchung " + buchungId + ")" : "";
  if (!whatsappKonfiguriert()) return false;
  if (!to) {
    console.warn("WhatsApp-Erinnerung nicht verschickt" + wer + ": Telefonnummer unbrauchbar.");
    return false;
  }
  if (!variable(uhrzeit)) {
    console.warn("WhatsApp-Erinnerung nicht verschickt" + wer + ": Uhrzeit fehlt.");
    return false;
  }
  const components = [{
    type: "body",
    parameters: [
      { type: "text", text: variable(vorname, "du") },
      { type: "text", text: variable(uhrzeit) },
      { type: "text", text: variable(adresse, "NEST BildungsBar") },
    ],
  }];
  if (whatsappMitAbsageButton()) {
    if (!absageToken) {
      console.warn("WhatsApp-Erinnerung nicht verschickt" + wer + ": Absage-Link fehlt (Spalte absage_token?).");
      return false;
    }
    components.push({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: String(absageToken) }] });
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
          name: process.env.WHATSAPP_TEMPLATE,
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
      console.warn("WhatsApp-Erinnerung fehlgeschlagen" + wer + " (" + res.status + "): " +
        (daten?.error?.message || "unbekannt") + (daten?.error?.error_data?.details ? " – " + daten.error.error_data.details : ""));
    }
    return res.ok;
  } catch (e) {
    console.warn("WhatsApp-Erinnerung nicht zugestellt" + wer + ": " + (e?.message || "unbekannt"));
    return false;
  }
}
