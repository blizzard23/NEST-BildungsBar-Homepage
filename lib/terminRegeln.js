/* Gemeinsame Regeln für Beratungstermine (Tabelle "buchungen"):
   Kapazität je Standort, Startdaten neuer Standorte und gesperrte Zeiträume.

   Genutzt von /api/buchung, /api/verfuegbarkeit, der Warteliste
   (lib/warteliste.js) und dem Erinnerungs-Cron. Die Werte müssen zu STANDORTE
   und GESPERRT_ALLE in public/assets/nest-app.js passen. */

import { reserviertAm } from "@/lib/terminReserviert";

export const STANDORTE = ["Wuppertal", "Essen", "Solingen", "Remscheid"];

export const KAPAZITAET = { Wuppertal: 4, Essen: 2, Solingen: 2, Remscheid: 2 };

// Neue Standorte sind bis zum Start gesperrt (buchbar erst ab Oktober 2026)
export const BUCHBAR_AB = { Solingen: "2026-10-01", Remscheid: "2026-10-01" };

// Gesperrte Zeiträume an laufenden Standorten (von/bis einschließlich).
// Muss zu STANDORTE.gesperrt in public/assets/nest-app.js passen.
export const GESPERRT = { Essen: [{ von: "2026-09-01", bis: "2026-09-30" }] };

// An ALLEN Standorten gesperrt (Weihnachtspause).
// Muss zu GESPERRT_ALLE in public/assets/nest-app.js passen.
export const GESPERRT_ALLE = [{ von: "2026-12-24", bis: "2027-01-01" }];

// Einziger Beratungsslot pro Tag (wie UHRZEIT in nest-app.js)
export const UHRZEIT = "17:00 Uhr";

export const IST_ISO = /^\d{4}-\d{2}-\d{2}$/;

// Heutiges Datum (YYYY-MM-DD) nach deutscher Zeit
export function heuteBerlin() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
}

// Datum (YYYY-MM-DD) plus n Tage
export function plusTage(iso, n) {
  const [j, m, t] = String(iso).split("-").map(Number);
  return new Date(Date.UTC(j, m - 1, t + n)).toISOString().slice(0, 10);
}

/* Grund, warum an diesem Tag nicht gebucht werden kann, sonst null:
   "noch nicht buchbar" oder "Zeitraum gesperrt". */
export function sperrGrund(standort, datum) {
  if (!datum) return null;
  const ab = BUCHBAR_AB[standort];
  if (ab && datum < ab) return "noch nicht buchbar";
  const zeitraeume = GESPERRT_ALLE.concat(GESPERRT[standort] || []);
  if (zeitraeume.some((z) => datum >= z.von && datum <= z.bis)) return "Zeitraum gesperrt";
  return null;
}

/* Belegte Plätze an einem Tag: Online-Buchungen (ohne abgesagte) plus fest
   reservierte Plätze. `admin` ist der Service-Role-Client, `sb` (optional)
   der anon-Client für die SECURITY-DEFINER-Funktion termin_belegung.
   Gibt null zurück, wenn nicht gezählt werden konnte. */
export async function belegtAm({ admin, sb }, standort, datum) {
  let anzahl = null;
  if (admin) {
    const { count, error } = await admin
      .from("buchungen").select("*", { count: "exact", head: true })
      .eq("standort", standort).eq("datum", datum)
      .is("abgesagt_am", null); // abgesagte Termine geben den Platz frei
    if (!error) anzahl = count || 0;
  }
  if (anzahl === null && sb) {
    const { data, error } = await sb.rpc("termin_belegung", { p_standort: standort });
    if (!error && Array.isArray(data)) {
      const row = data.find((r) => String(r.datum).slice(0, 10) === datum);
      anzahl = row ? Number(row.anzahl) || 0 : 0;
    }
  }
  if (anzahl === null) return null;
  return anzahl + reserviertAm(standort, datum);
}

/* Freie Plätze an einem Tag (0, wenn gesperrt oder voll; null, wenn nicht
   gezählt werden konnte). */
export async function freiePlaetze(clients, standort, datum) {
  const cap = KAPAZITAET[standort] || 0;
  if (!cap || !IST_ISO.test(datum || "") || sperrGrund(standort, datum)) return 0;
  const belegt = await belegtAm(clients, standort, datum);
  if (belegt === null) return null;
  return Math.max(0, cap - belegt);
}
