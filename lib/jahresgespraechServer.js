import crypto from "node:crypto";
import { bewerbungstoolFirmen } from "@/lib/vertrieb";
import { firmenSchluessel } from "@/lib/firmenName";

/* =========================================================
   Jahresgespräch – nur serverseitig.

   Verknüpft Terminbuchungen mit dem Ausbildungscheck und dem
   Vertriebscockpit. Das Unternehmen ist dort überall der (ursprüngliche)
   Firmenname aus dem Bewerbungstool ("firma", siehe lib/vertrieb.js).

   - partnerVerzeichnis(): Partnerliste fürs Dropdown auf /jahresgespraech.
     Nach außen gehen nur Anzeigename, weitere Suchnamen, die Firmenanschrift
     (füllt das Feld "Wo findet das Gespräch statt?" vor) und eine kurze
     Kennung (Hash), nie Kontakte oder andere Daten aus dem Bewerbungstool.
   - firmaZuordnen(): Kennung aus dem Dropdown oder eindeutiger Name.
   - buchungSpeichern(): Tabelle jahresgespraech_buchungen
     (supabase/jahresgespraech.sql).
   - cockpitGebucht(): Gesprächsstufe im Vertriebscockpit auf "gebucht".
   ========================================================= */

export const TABELLE = "jahresgespraech_buchungen";
const CACHE_MS = 5 * 60 * 1000;
let cache = { zeit: 0, liste: null };

export function firmenId(firma) {
  return crypto.createHash("sha256").update("jahresgespraech-firma\n" + firma).digest("base64url").slice(0, 12);
}

/* "Musterstr. 5, 42103 Wuppertal" – nur mit Straße, sonst leer (nur ein Ort
   hilft beim Gespräch vor Ort nicht weiter) */
function anschriftText(a) {
  if (!a || !a.strasse) return "";
  const ort = [a.plz, a.ort].filter(Boolean).join(" ");
  return [a.strasse, ort].filter(Boolean).join(", ");
}

/* [{ id, firma, name, alias[], adresse }], nach Name sortiert. Weitere Suchnamen: die
   Kurzform aus dem Bewerbungstool und der Name aus der Partner-Registrierung
   (partner_firmen), falls er abweicht. */
export async function partnerVerzeichnis(db, { frisch = false } = {}) {
  if (!frisch && cache.liste && Date.now() - cache.zeit < CACHE_MS) return cache.liste;

  const [bt, pf] = await Promise.all([
    bewerbungstoolFirmen(db),
    db.from("partner_firmen").select("name,vertrieb_firma").eq("aktiv", true).not("vertrieb_firma", "is", null),
  ]);
  if (pf.error) console.warn("Jahresgespräch: partner_firmen nicht lesbar – " + pf.error.message);

  const nachFirma = new Map();
  for (const [firma, info] of bt.firmen) {
    nachFirma.set(firma, { id: firmenId(firma), firma, name: info.name, namen: [firma], adresse: anschriftText(info.anschrift) });
  }
  for (const p of pf.data || []) {
    const e = nachFirma.get(p.vertrieb_firma);
    if (e && p.name) e.namen.push(p.name);
  }

  const liste = [];
  for (const e of nachFirma.values()) {
    const gesehen = new Set([firmenSchluessel(e.name)]);
    const alias = [];
    for (const n of e.namen) {
      const s = firmenSchluessel(n);
      if (s && !gesehen.has(s)) {
        gesehen.add(s);
        alias.push(n.trim());
      }
    }
    liste.push({ id: e.id, firma: e.firma, name: e.name, alias, adresse: e.adresse });
  }
  liste.sort((a, b) => a.name.localeCompare(b.name, "de"));

  cache = { zeit: Date.now(), liste };
  return liste;
}

/* Für den Browser: ohne den internen Schlüssel "firma" */
export function oeffentlicheListe(liste) {
  return liste.map(({ id, name, alias, adresse }) => ({
    id,
    name,
    ...(alias.length ? { alias } : {}),
    ...(adresse ? { adresse } : {}),
  }));
}

/* Eintrag aus dem Verzeichnis oder null. Zuerst die Kennung aus dem
   Dropdown; sonst der eingetippte Name, wenn er genau einem Unternehmen
   entspricht (Anzeigename, Kurzform oder Name aus der Registrierung). */
export function firmaZuordnen(liste, { firmaId, unternehmen }) {
  if (firmaId) {
    const e = liste.find((x) => x.id === firmaId);
    if (e) return e;
  }
  const s = firmenSchluessel(unternehmen);
  if (!s) return null;
  const treffer = liste.filter((x) => [x.name, ...x.alias].some((n) => firmenSchluessel(n) === s));
  return treffer.length === 1 ? treffer[0] : null;
}

/* Fehlt die Tabelle (supabase/jahresgespraech.sql noch nicht ausgeführt)? */
export function terminTabelleFehlt(err) {
  const m = `${err?.message || ""} ${err?.code || ""}`;
  return /jahresgespraech_buchungen/.test(m) && /(does not exist|42P01|PGRST205|schema cache)/i.test(m);
}

export async function buchungSpeichern(db, t, { status, firma, eventId }) {
  const { data, error } = await db
    .from(TABELLE)
    .insert({
      firma: firma || null,
      unternehmen: t.unternehmen,
      name: t.name,
      email: t.email,
      telefon: t.telefon || null,
      adresse: t.adresse || null,
      nachricht: t.nachricht || null,
      datum: t.datum,
      uhrzeit: t.uhrzeit,
      status,
      event_id: eventId || null,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

/* Vertriebscockpit: Gesprächsstufe auf "gebucht" – außer das Gespräch ist
   dort schon als "geführt" eingetragen (das setzt der Ausbildungscheck). */
export async function cockpitGebucht(db, firma) {
  const { data, error } = await db.from("vertrieb_partner").select("gespraech").eq("firma", firma).maybeSingle();
  if (error) throw error;
  if (data?.gespraech === "geführt" || data?.gespraech === "gebucht") return;
  const { error: e2 } = await db.from("vertrieb_partner").upsert({ firma, gespraech: "gebucht" }, { onConflict: "firma" });
  if (e2) throw e2;
}

/* Vertriebscockpit nach einer Absage: "gebucht" zurück auf "offen", wenn für
   das Unternehmen kein anderer Termin mehr gebucht ist. */
export async function cockpitNachAbsage(db, firma) {
  const { count, error } = await db
    .from(TABELLE)
    .select("id", { count: "exact", head: true })
    .eq("firma", firma)
    .eq("status", "gebucht");
  if (error) throw error;
  if (count) return;
  const { error: e2 } = await db.from("vertrieb_partner").update({ gespraech: "offen" }).eq("firma", firma).eq("gespraech", "gebucht");
  if (e2) throw e2;
}

/* Alle offenen Buchungen (gebucht oder angefragt) für den Ausbildungscheck.
   -> { termine, fehlt } – fehlt: Tabelle ist noch nicht angelegt */
export async function ladeTermine(db) {
  const { data, error } = await db
    .from(TABELLE)
    .select("id,firma,unternehmen,name,email,telefon,adresse,nachricht,datum,uhrzeit,status,erstellt_am")
    .in("status", ["gebucht", "angefragt"])
    .order("datum", { ascending: true })
    .order("uhrzeit", { ascending: true });
  if (error) {
    if (terminTabelleFehlt(error)) return { termine: [], fehlt: true };
    throw error;
  }
  return { termine: data || [], fehlt: false };
}
