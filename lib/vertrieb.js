import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { FELDER, OPTIONEN, ZIEL_FELDER } from "@/lib/vertriebOptionen";

/* =========================================================
   Vertriebscockpit – nur serverseitig verwenden.

   Zugang: ein Team-Passwort in der Umgebungsvariable VERTRIEB_PASSWORT
   (mind. 8 Zeichen). Nach dem Login gibt es ein HMAC-signiertes Cookie
   (HttpOnly, 14 Tage). Der Signaturschlüssel wird aus dem Passwort und
   einem Server-Geheimnis abgeleitet: Wer das Passwort in Vercel ändert,
   meldet damit alle sofort ab. Ohne Passwort bleibt die Seite gesperrt.

   Daten: Die Firmenliste kommt aus dem Bewerbungstool (Tabelle bewerb_state,
   gleiche Logik wie dort: Basisdatensatz + Änderungen + eigene Firmen) und
   wird nur gelesen. Die Vertriebsdaten liegen in vertrieb_partner.
   ========================================================= */

export const COOKIE = "nest_vertrieb";
const MAX_ALTER_S = 60 * 60 * 24 * 14;
const MIN_LAENGE = 8;

function passwort() {
  const p = process.env.VERTRIEB_PASSWORT || "";
  return p.length >= MIN_LAENGE ? p : null;
}

export function zugangEingerichtet() {
  return Boolean(passwort() && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL);
}

function schluessel() {
  const p = passwort();
  if (!p) return null;
  const geheim = process.env.VERTRIEB_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return crypto.createHash("sha256").update(`nest-vertrieb\n${p}\n${geheim}`).digest();
}

const hash = (s) => crypto.createHash("sha256").update(String(s), "utf8").digest();

export function passwortStimmt(eingabe) {
  const p = passwort();
  if (!p || typeof eingabe !== "string" || !eingabe) return false;
  return crypto.timingSafeEqual(hash(eingabe), hash(p));
}

function signiere(text) {
  return crypto.createHmac("sha256", schluessel()).update(text).digest("base64url");
}

export function neuesToken() {
  const ablauf = String(Date.now() + MAX_ALTER_S * 1000);
  return `${ablauf}.${signiere(ablauf)}`;
}

function tokenGueltig(token) {
  if (!schluessel() || typeof token !== "string") return false;
  const [ablauf, mac] = token.split(".");
  if (!/^\d{13}$/.test(ablauf || "") || !mac || Number(ablauf) < Date.now()) return false;
  const soll = Buffer.from(signiere(ablauf));
  const ist = Buffer.from(mac);
  return soll.length === ist.length && crypto.timingSafeEqual(soll, ist);
}

/* Für Server-Komponenten und Route-Handler */
export function angemeldet() {
  return tokenGueltig(cookies().get(COOKIE)?.value);
}

export function sitzungsCookie(res, token) {
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: token ? MAX_ALTER_S : 0,
  });
  return res;
}

const NO_STORE = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow" };

export function antwort(daten, status = 200) {
  return NextResponse.json(daten, { status, headers: NO_STORE });
}

/* Wache für alle Routen unter /api/vertrieb. Gibt eine fertige Fehlerantwort
   zurück oder null, wenn es weitergehen darf. Schreibende Anfragen müssen
   zusätzlich von derselben Seite kommen (kein Cross-Site-Request). */
export function wache(req) {
  if (!zugangEingerichtet()) return antwort({ error: "Zugang ist noch nicht eingerichtet." }, 503);
  if (!angemeldet()) return antwort({ error: "Nicht angemeldet", code: "UNAUTHENTICATED" }, 401);
  if (req.method !== "GET" && !gleicheHerkunft(req)) return antwort({ error: "Ungültige Herkunft" }, 403);
  return null;
}

export function gleicheHerkunft(req) {
  const origin = req.headers.get("origin");
  if (!origin) return true; // gleiche Seite ohne Origin-Header (ältere Browser)
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") || req.headers.get("host"));
  } catch {
    return false;
  }
}

export function datenbank() {
  return supabaseAdmin();
}

/* ---------- Bewerbungstool ---------- */

/* Im Bewerbungstool stehen teils Platzhalter statt Angaben ("-", "Ansprechpartner auswählen") */
const PLATZHALTER = new Set(["-", "–", "ansprechpartner auswählen"]);
const txt = (v) => {
  const t = typeof v === "string" ? v.trim() : "";
  return PLATZHALTER.has(t.toLowerCase()) ? "" : t;
};

/* Anschrift aus dem Bewerbungstool ({ strasse, plz, ort }); fehlende Teile bleiben leer */
function anschrift(a, ortFallback) {
  const x = a && typeof a === "object" ? a : {};
  return { strasse: txt(x.strasse), plz: txt(x.plz), ort: txt(x.ort) || txt(ortFallback) };
}

/* Gleiche Zusammenführung wie im Bewerbungstool (public/index.html, _mergeCompanies):
   Basisfirmen mit Änderungen überschrieben, dahinter die selbst angelegten, ohne die
   im Admin-Bereich entfernten (Löschliste "deleted").
   Schlüssel ist wie dort der ursprüngliche Name (_key): Wird ein Unternehmen im
   Bewerbungstool umbenannt, bleiben seine Vertriebsdaten verknüpft. Angezeigt wird
   der aktuelle Name. */
export async function bewerbungstoolFirmen(db) {
  const { data, error } = await db
    .from("bewerb_state")
    .select("key,value,updated_at")
    .in("key", ["companies_base", "companies"]);
  if (error) throw new Error(`Bewerbungstool nicht lesbar: ${error.message}`);

  const basisZeile = data.find((z) => z.key === "companies_base");
  const zustandZeile = data.find((z) => z.key === "companies");
  const basis = Array.isArray(basisZeile?.value?.firmen) ? basisZeile.value.firmen : [];
  const zustand = zustandZeile?.value || {};
  const edits = zustand.edits && typeof zustand.edits === "object" ? zustand.edits : {};
  const eigene = Array.isArray(zustand.custom) ? zustand.custom : [];
  const entfernt = new Set(Array.isArray(zustand.deleted) ? zustand.deleted.filter((n) => typeof n === "string") : []);

  const liste = new Map();
  for (const c of basis) {
    const schluessel = typeof c?.name === "string" ? c.name : "";
    if (!schluessel.trim() || entfernt.has(schluessel) || liste.has(schluessel)) continue;
    const ov = edits[schluessel] && typeof edits[schluessel] === "object" ? edits[schluessel] : {};
    liste.set(schluessel, {
      name: txt(ov.name) || schluessel.trim(),
      kontakt: txt("kontakt" in ov ? ov.kontakt : c.kontakt),
      email: txt("email" in ov ? ov.email : c.email),
      ort: txt(ov.adresse ? ov.adresse.ort : c.ort),
      anschrift: anschrift(ov.adresse, c.ort),
      eigen: false,
    });
  }
  for (const c of eigene) {
    const schluessel = typeof c?.name === "string" ? c.name : "";
    if (!schluessel.trim() || entfernt.has(schluessel) || liste.has(schluessel)) continue;
    liste.set(schluessel, {
      name: schluessel.trim(),
      kontakt: txt(c.kontakt),
      email: txt(c.email),
      ort: txt(c.adresse?.ort),
      anschrift: anschrift(c.adresse),
      eigen: true,
    });
  }

  return {
    firmen: liste,
    aktualisiert: zustandZeile?.updated_at || basisZeile?.updated_at || null,
    basisVorhanden: basis.length > 0,
  };
}

/* ---------- Eingaben prüfen ---------- */

export function feldWert(feld, roh) {
  const regel = FELDER[feld];
  if (!regel) return { fehler: "Unbekanntes Feld" };
  if (roh === null || roh === undefined || roh === "") return { wert: null };

  if (regel.typ === "auswahl") {
    return OPTIONEN[feld].includes(roh) ? { wert: roh } : { fehler: "Ungültiger Wert" };
  }
  if (regel.typ === "zahl" || regel.typ === "geld") {
    const n = Number(String(roh).replace(",", "."));
    if (!Number.isFinite(n) || n < 0 || n > regel.max) return { fehler: "Ungültige Zahl" };
    return { wert: regel.typ === "zahl" ? Math.round(n) : Math.round(n * 100) / 100 };
  }
  const t = String(roh).trim();
  if (t.length > regel.max) return { fehler: `Höchstens ${regel.max} Zeichen` };
  return { wert: t || null };
}

export function zieleWert(roh) {
  if (!roh || typeof roh !== "object") return { fehler: "Ungültige Ziele" };
  const out = {};
  for (const [k, { min, max }] of Object.entries(ZIEL_FELDER)) {
    const n = Number(roh[k]);
    if (!Number.isFinite(n) || n < min || n > max) return { fehler: `Ungültiger Wert für ${k}` };
    out[k] = Math.round(n);
  }
  return { wert: out };
}

export const ZIELE_STANDARD = {
  jahr: 2027,
  vorjahr: 2026,
  preisWorkshop: 0,
  preisZusatz: 0,
  workshops: 0,
  partnerMitWorkshop: 0,
  gespraeche: 0,
  gutscheine: 0,
  zusatz: 0,
};
