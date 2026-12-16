/* Warteliste für Beratungstermine (Tabellen in supabase/warteliste.sql).

   Ablauf:
   1) Gast trägt sich im Anfrageformular auf /terminbuchung ein
      (/api/warteliste) und bekommt eine Bestätigung mit Abmelde-Link.
   2) Wird ein gebuchter Platz frei (Absage über den Link oder Löschen im
      Partner-Portal), schreibt ein Trigger den Termin in
      warteliste_freie_plaetze.
   3) verarbeiteFreiePlaetze() schickt den ältesten Einträgen dieses
      Standorts (höchstens MAX_HINWEISE_PRO_PLATZ) eine Mail und, wenn
      gewünscht, eine WhatsApp mit dem Button „Termin buchen“
      (/warteliste/termin/<hinweis-id>). Aufgerufen direkt nach einer Absage,
      nach dem Löschen im Partner-Portal und als Nachzügler im täglichen Cron.
   4) Ein Klick auf „Verbindlich buchen“ legt die Buchung an
      (/api/warteliste/buchen → lib/terminBuchen.js). Wer zuerst klickt,
      bekommt den Platz; die anderen sehen „schon vergeben“ und bleiben auf
      der Warteliste.
   5) Wer (auch auf normalem Weg) bucht, wird anhand der E-Mail-Adresse
      automatisch von der Warteliste genommen. Einträge laufen nach
      WARTELISTE_TAGE ab und werden ein halbes Jahr nach ihrem Ende gelöscht.

   Alle Zugriffe laufen über den Service-Role-Client: Besucher dürfen die
   Tabellen weder lesen noch schreiben. */

import { sendeMail, mailKonfiguriert, absender, empfaengerTeam } from "@/lib/mailer";
import { wartelistePlatzFreiMail, terminKurz } from "@/lib/terminMail";
import { heuteBerlin, plusTage, freiePlaetze, UHRZEIT, STANDORTE, IST_ISO } from "@/lib/terminRegeln";
import { datumLang } from "@/lib/veranstaltungMail";
import { sendeWhatsAppWarteliste, whatsappWartelisteKonfiguriert } from "@/lib/whatsapp";

export const WARTELISTE_TAGE = 60;          // so lange gilt ein Eintrag
export const MAX_HINWEISE_PRO_PLATZ = 10;   // so viele Personen je freiem Platz
export const LOESCHEN_NACH_TAGEN = 180;     // beendete Einträge danach löschen

export const IST_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IST_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function wartelisteTerminLink(basis, hinweisId) {
  return `${basis}/warteliste/termin/${encodeURIComponent(hinweisId)}`;
}

export function wartelisteAbmeldeLink(basis, token) {
  return `${basis}/warteliste/abmelden/${encodeURIComponent(token)}`;
}

export function normEmail(e) {
  return String(e || "").trim().toLowerCase();
}

// Termin-Objekt (wie eine Buchung) für einen freien Platz
export function freierTermin(standort, datum) {
  return { standort, datum, datum_text: datumLang(datum), uhrzeit: UHRZEIT };
}

// ---------------------------------------------------------------------
// Eintragen / Austragen
// ---------------------------------------------------------------------

/* Neuer Eintrag – oder, wenn dieselbe E-Mail schon aktiv auf der Liste
   steht, den vorhandenen ergänzen (Standorte zusammenführen, Gültigkeit
   verlängern). Der Platz in der Reihenfolge (created_at) bleibt erhalten.
   -> { eintrag, aktualisiert } */
export async function trageEin(admin, daten) {
  const email = normEmail(daten.email);
  const gueltig_bis = plusTage(heuteBerlin(), WARTELISTE_TAGE);
  const { data: vorhanden, error } = await admin
    .from("warteliste").select("*")
    .eq("status", "aktiv").eq("email", email)
    .order("created_at", { ascending: false }).limit(1);
  if (error) throw error;

  const alt = vorhanden && vorhanden[0];
  if (alt) {
    const standorte = STANDORTE.filter((o) => (alt.standorte || []).includes(o) || daten.standorte.includes(o));
    const nachricht = [daten.nachricht, alt.nachricht].filter(Boolean).join("\n\n— früherer Eintrag —\n").slice(0, 4000);
    const { data, error: e2 } = await admin
      .from("warteliste")
      .update({
        standorte, name: daten.name, telefon: daten.telefon || alt.telefon,
        whatsapp: daten.whatsapp, schule: daten.schule || alt.schule,
        nachricht: nachricht || null, gueltig_bis,
      })
      .eq("id", alt.id).select("*").single();
    if (e2) throw e2;
    return { eintrag: data, aktualisiert: true };
  }

  const { data, error: e3 } = await admin
    .from("warteliste")
    .insert({ ...daten, email, gueltig_bis })
    .select("*").single();
  if (e3) throw e3;
  return { eintrag: data, aktualisiert: false };
}

// Eintrag über den Abmelde-Link beenden -> Eintrag (oder null)
export async function meldeAb(admin, token) {
  const { data: eintrag, error } = await admin.from("warteliste").select("*").eq("token", token).maybeSingle();
  if (error) throw error;
  if (!eintrag) return null;
  if (eintrag.status !== "aktiv") return { ...eintrag, schon: true };
  const { error: e2 } = await admin
    .from("warteliste").update({ status: "abgemeldet", status_am: new Date().toISOString() })
    .eq("id", eintrag.id).eq("status", "aktiv");
  if (e2) throw e2;
  return { ...eintrag, status: "abgemeldet", schon: false };
}

/* Nach einer Buchung: aktive Einträge mit derselben E-Mail (und der
   Eintrag, über dessen Hinweis gebucht wurde) gelten als erledigt. */
export async function alsGebuchtMarkieren(admin, { email, hinweisId, eintragId } = {}) {
  const jetzt = new Date().toISOString();
  if (hinweisId) {
    await admin.from("warteliste_hinweise").update({ gebucht_am: jetzt }).eq("id", hinweisId).is("gebucht_am", null);
  }
  const ids = new Set(eintragId ? [eintragId] : []);
  const mail = normEmail(email);
  if (IST_EMAIL.test(mail)) {
    const { data } = await admin.from("warteliste").select("id").eq("status", "aktiv").eq("email", mail);
    (data || []).forEach((r) => ids.add(r.id));
  }
  if (!ids.size) return 0;
  const { data: geaendert } = await admin
    .from("warteliste").update({ status: "gebucht", status_am: jetzt })
    .in("id", [...ids]).eq("status", "aktiv").select("id");
  return (geaendert || []).length;
}

// Hinweis + Eintrag für den Buchungs-Link laden -> { hinweis, eintrag } oder null
export async function ladeHinweis(admin, id) {
  const { data: hinweis, error } = await admin.from("warteliste_hinweise").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!hinweis) return null;
  const { data: eintrag, error: e2 } = await admin.from("warteliste").select("*").eq("id", hinweis.warteliste_id).maybeSingle();
  if (e2) throw e2;
  if (!eintrag) return null;
  return { hinweis, eintrag };
}

// ---------------------------------------------------------------------
// Freie Plätze verarbeiten
// ---------------------------------------------------------------------

/* Arbeitet die Warteschlange warteliste_freie_plaetze ab. Jeder Eintrag der
   Schlange wird genau einmal verarbeitet (auch bei parallelen Aufrufen).
   clients: { admin (Pflicht), sb (optional) }
   -> { plaetze, hinweise, mails, whatsapps } */
export async function verarbeiteFreiePlaetze({ admin, sb }, { basis, max = 30 } = {}) {
  const leer = { plaetze: 0, hinweise: 0, mails: 0, whatsapps: 0 };
  if (!admin) return leer;
  const { data: offen, error } = await admin
    .from("warteliste_freie_plaetze").select("id")
    .is("verarbeitet_am", null).order("created_at", { ascending: true }).limit(max);
  if (error) return { ...leer, fehler: error.message };
  if (!offen || !offen.length) return leer;

  // Nur verarbeiten, was dieser Aufruf für sich markieren konnte
  const { data: meine, error: e2 } = await admin
    .from("warteliste_freie_plaetze").update({ verarbeitet_am: new Date().toISOString() })
    .in("id", offen.map((o) => o.id)).is("verarbeitet_am", null)
    .select("standort, datum");
  if (e2) return { ...leer, fehler: e2.message };

  const morgen = plusTage(heuteBerlin(), 1);
  const termine = new Map();
  (meine || []).forEach((p) => {
    const datum = String(p.datum).slice(0, 10);
    if (IST_ISO.test(datum) && datum >= morgen) termine.set(p.standort + "|" + datum, { standort: p.standort, datum });
  });

  const summe = { ...leer, plaetze: termine.size };
  for (const t of termine.values()) {
    // Ist der Platz (noch) wirklich frei? Er kann schon wieder gebucht sein.
    const frei = await freiePlaetze({ admin, sb }, t.standort, t.datum);
    if (!frei) continue;
    const r = await benachrichtige(admin, t, { basis });
    summe.hinweise += r.hinweise;
    summe.mails += r.mails;
    summe.whatsapps += r.whatsapps;
  }
  return summe;
}

/* Älteste aktive Einträge des Standorts, die zu diesem Termin noch keinen
   Hinweis bekommen haben, informieren. */
async function benachrichtige(admin, { standort, datum }, { basis }) {
  const ergebnis = { hinweise: 0, mails: 0, whatsapps: 0 };
  const { data: kandidaten, error } = await admin
    .from("warteliste").select("*")
    .eq("status", "aktiv").contains("standorte", [standort]).gte("gueltig_bis", heuteBerlin())
    .order("created_at", { ascending: true }).limit(200);
  if (error) { console.error("Warteliste laden:", error.message); return ergebnis; }
  if (!kandidaten || !kandidaten.length) return ergebnis;

  const { data: schon } = await admin
    .from("warteliste_hinweise").select("warteliste_id")
    .eq("standort", standort).eq("datum", datum);
  const bekannt = new Set((schon || []).map((h) => h.warteliste_id));
  const auswahl = kandidaten.filter((k) => !bekannt.has(k.id)).slice(0, MAX_HINWEISE_PRO_PLATZ);
  if (!auswahl.length) return ergebnis;

  // Hinweise anlegen; ein paralleler Aufruf scheitert an der Eindeutigkeit
  const { data: neu, error: e2 } = await admin
    .from("warteliste_hinweise")
    .upsert(auswahl.map((k) => ({ warteliste_id: k.id, standort, datum })),
      { onConflict: "warteliste_id,standort,datum", ignoreDuplicates: true })
    .select("id, warteliste_id");
  if (e2) { console.error("Warteliste-Hinweise anlegen:", e2.message); return ergebnis; }

  const termin = freierTermin(standort, datum);
  const kannMailen = mailKonfiguriert();
  const von = absender("NEST BildungsBar");
  const nachId = Object.fromEntries(auswahl.map((k) => [k.id, k]));

  for (const h of neu || []) {
    const k = nachId[h.warteliste_id];
    if (!k) continue;
    ergebnis.hinweise++;
    const buchenLink = wartelisteTerminLink(basis, h.id);
    const abmelden = wartelisteAbmeldeLink(basis, k.token);
    let mail = false, whatsapp = false;

    if (kannMailen && IST_EMAIL.test(k.email || "")) {
      try {
        const m = wartelistePlatzFreiMail({ eintrag: k, termin, basis, buchenLink, abmelden });
        await sendeMail({ from: von, to: k.email, replyTo: empfaengerTeam(), subject: m.subject, text: m.text, html: m.html });
        mail = true;
        ergebnis.mails++;
      } catch (e) {
        console.error("Warteliste: Mail an Eintrag " + k.id + " fehlgeschlagen –", e?.message || e);
      }
    }
    if (k.whatsapp === true && whatsappWartelisteKonfiguriert()) {
      whatsapp = await sendeWhatsAppWarteliste(k.telefon, {
        vorname: String(k.name || "").trim().split(/\s+/)[0],
        wann: terminKurz(termin),
        standort,
      }, { hinweisId: h.id });
      if (whatsapp) ergebnis.whatsapps++;
    }

    await admin.from("warteliste_hinweise").update({ mail, whatsapp }).eq("id", h.id);
    await admin.from("warteliste")
      .update({ hinweise: (Number(k.hinweise) || 0) + 1, zuletzt_hinweis_am: new Date().toISOString() })
      .eq("id", k.id);
  }
  return ergebnis;
}

// ---------------------------------------------------------------------
// Aufräumen (täglicher Cron)
// ---------------------------------------------------------------------
export async function wartelisteAufraeumen(admin) {
  const heute = heuteBerlin();
  const jetzt = new Date();
  const { data: abgelaufen, error } = await admin
    .from("warteliste").update({ status: "abgelaufen", status_am: jetzt.toISOString() })
    .eq("status", "aktiv").lt("gueltig_bis", heute).select("id");
  if (error) return { fehler: error.message };
  const grenze = new Date(jetzt.getTime() - LOESCHEN_NACH_TAGEN * 864e5).toISOString();
  const { data: geloescht, error: e2 } = await admin
    .from("warteliste").delete()
    .neq("status", "aktiv").lt("status_am", grenze).select("id");
  if (e2) return { fehler: e2.message };
  return { abgelaufen: (abgelaufen || []).length, geloescht: (geloescht || []).length };
}
