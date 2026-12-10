"use client";

import { useMemo, useState } from "react";
import { endeVon } from "@/lib/jahresgespraech";
import { Ic } from "./Bausteine";

/* Termine aus /jahresgespraech: Wer hat schon ein Jahresgespräch gebucht?
   Buchungen ohne Zuordnung (Unternehmen frei eingetippt) lassen sich hier
   einem Partner zuordnen; entfernte Termine verschwinden aus der Übersicht
   (der Eintrag im Outlook-Kalender bleibt davon unberührt). */

const heuteIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function datumKurz(iso, mitWochentag = true) {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("de-DE", { ...(mitWochentag ? { weekday: "short" } : {}), day: "2-digit", month: "2-digit", year: "numeric" });
}

/* "Mi., 20.01.2027 · 12:00 Uhr" – für die Zeilen in der Übersicht */
export function terminKurz(t) {
  return `${datumKurz(t.datum)} · ${t.uhrzeit} Uhr`;
}

/* Je Unternehmen der wichtigste Termin: gebucht vor angefragt, dann der
   nächste anstehende, sonst der letzte vergangene. */
export function termineNachFirma(termine) {
  const heute = heuteIso();
  const wert = (t) => (t.status === "gebucht" ? 0 : 2) + (t.datum >= heute ? 0 : 1);
  const m = new Map();
  for (const t of termine) {
    if (!t.firma) continue;
    const alt = m.get(t.firma);
    if (!alt || wert(t) < wert(alt) || (wert(t) === wert(alt) && (t.datum >= heute ? t.datum < alt.datum : t.datum > alt.datum))) {
      m.set(t.firma, t);
    }
  }
  return m;
}

export default function Termine({ termine, firmen, checks, hinweis, onStart, aendern }) {
  const [laeuft, setLaeuft] = useState("");
  const [fehler, setFehler] = useState("");
  const [nurOhne, setNurOhne] = useState(false);

  const nachFirma = useMemo(() => new Map(firmen.map((f) => [f.firma, f])), [firmen]);
  const checkVon = useMemo(() => new Map(Object.values(checks).map((c) => [c.firma, c])), [checks]);
  const heute = heuteIso();

  const zugeordnet = (t) => Boolean(t.firma && nachFirma.has(t.firma));
  const ohne = termine.filter((t) => !zugeordnet(t));
  const sichtbar = nurOhne ? ohne : termine;
  const anstehend = sichtbar.filter((t) => t.datum >= heute);
  const vergangen = sichtbar.filter((t) => t.datum < heute).reverse();
  const gebucht = termine.filter((t) => t.status === "gebucht").length;

  async function ausfuehren(t, neu) {
    setFehler("");
    setLaeuft(t.id);
    try {
      await aendern(t.id, neu);
    } catch (err) {
      setFehler(err?.message === "Failed to fetch" ? "Keine Verbindung. Bitte erneut versuchen." : err?.message || "Nicht gespeichert.");
    }
    setLaeuft("");
  }

  function entfernen(t) {
    const wer = nachFirma.get(t.firma)?.name || t.unternehmen;
    if (!window.confirm(`Termin von ${wer} am ${datumKurz(t.datum)} aus der Übersicht entfernen?\n\nDer Eintrag im Outlook-Kalender bleibt bestehen. Bitte dort selbst absagen.`)) return;
    ausfuehren(t, { status: "abgesagt" });
  }

  const karte = (t) => {
    const f = nachFirma.get(t.firma);
    const c = f ? checkVon.get(f.firma) : null;
    const vorbei = t.datum < heute;
    const beschaeftigt = laeuft === t.id;
    return (
      <li key={t.id} className={`ac-termin-karte${vorbei ? " is-vorbei" : ""}${f ? "" : " is-ohne"}`}>
        <div className="ac-termin-wann">
          <b>{datumKurz(t.datum)}</b>
          <span>{t.uhrzeit}–{endeVon(t.uhrzeit) || "?"} Uhr</span>
        </div>
        <div className="ac-termin-text">
          <div className="ac-termin-titel">
            <b>{f ? f.name : t.unternehmen}</b>
            <span className={`ac-pill ac-pill--${t.status === "gebucht" ? "abgeschlossen" : "entwurf"}`}>
              {t.status === "gebucht" ? "Gebucht" : "Angefragt"}
            </span>
          </div>
          {!f ? (
            <small className="ac-termin-warn">Eingetragen als „{t.unternehmen}“ – noch keinem Partner zugeordnet</small>
          ) : t.unternehmen && t.unternehmen !== f.name ? (
            <small>Eingetragen als „{t.unternehmen}“</small>
          ) : null}
          <small>
            {t.name}
            {t.email ? <> · <a href={`mailto:${t.email}`}>{t.email}</a></> : null}
            {t.telefon ? <> · <a href={`tel:${t.telefon.replace(/[^\d+]/g, "")}`}>{t.telefon}</a></> : null}
          </small>
          {t.adresse ? <small>{t.adresse}</small> : null}
          {t.nachricht ? <p className="ac-termin-notiz">„{t.nachricht}“</p> : null}
        </div>
        <div className="ac-termin-aktionen">
          <label className="ac-termin-zuordnung">
            <span>Partner</span>
            <select
              value={t.firma || ""}
              disabled={beschaeftigt}
              onChange={(e) => ausfuehren(t, { firma: e.target.value || null })}
            >
              <option value="">– nicht zugeordnet –</option>
              {t.firma && !f ? <option value={t.firma}>{t.firma} (nicht mehr im Bewerbungstool)</option> : null}
              {firmen.map((x) => (
                <option key={x.firma} value={x.firma}>{x.name}</option>
              ))}
            </select>
          </label>
          <div className="ac-termin-knoepfe">
            {f ? (
              <button type="button" className="vc-btn vc-btn--ink vc-btn--sm" onClick={() => onStart(f)}>
                {c?.status === "abgeschlossen" ? "Ergebnis" : c ? "Check fortsetzen" : "Check starten"}
              </button>
            ) : null}
            {t.status === "angefragt" ? (
              <button type="button" className="vc-btn vc-btn--rand vc-btn--sm" disabled={beschaeftigt} onClick={() => ausfuehren(t, { status: "gebucht" })}>
                Als gebucht markieren
              </button>
            ) : null}
            <button type="button" className="vc-btn vc-btn--rand vc-btn--sm" disabled={beschaeftigt} onClick={() => entfernen(t)}>
              Entfernen
            </button>
          </div>
        </div>
      </li>
    );
  };

  return (
    <>
      <div className="ac-listenkopf">
        <p className="ac-termine-zahlen">
          <b>{gebucht}</b> {gebucht === 1 ? "Termin" : "Termine"} gebucht
          {termine.length - gebucht ? <> · <b>{termine.length - gebucht}</b> angefragt</> : null}
          {ohne.length ? <> · <b>{ohne.length}</b> ohne Zuordnung</> : null}
        </p>
        {ohne.length ? (
          <div className="ac-chips" role="group" aria-label="Termine filtern">
            <button type="button" className={`ac-chip${!nurOhne ? " is-an" : ""}`} aria-pressed={!nurOhne} onClick={() => setNurOhne(false)}>
              Alle <span className="ac-chip-zahl">{termine.length}</span>
            </button>
            <button type="button" className={`ac-chip${nurOhne ? " is-an" : ""}`} aria-pressed={nurOhne} onClick={() => setNurOhne(true)}>
              Ohne Zuordnung <span className="ac-chip-zahl">{ohne.length}</span>
            </button>
          </div>
        ) : null}
      </div>
      {hinweis ? <p className="ac-fehlerbox" role="alert">{hinweis}</p> : null}
      {fehler ? <p className="ac-fehlerbox" role="alert">{fehler}</p> : null}

      {!termine.length ? (
        <p className="ac-leerhinweis">
          Noch keine Termine. Bucht ein Partner sein Jahresgespräch über die Website (/jahresgespraech), steht es hier.
        </p>
      ) : (
        <>
          {anstehend.length ? (
            <ul className="ac-termine">{anstehend.map(karte)}</ul>
          ) : (
            <p className="ac-leerhinweis">Keine anstehenden Termine für diese Auswahl.</p>
          )}
          {vergangen.length ? (
            <>
              <h2 className="ac-termine-zwischen">Vergangen</h2>
              <ul className="ac-termine">{vergangen.map(karte)}</ul>
            </>
          ) : null}
        </>
      )}
      <p className="ac-termine-fuss">
        {Ic.kalender} Termine kommen automatisch von der Seite Jahresgespräch. Wählt der Partner dort sein Unternehmen aus der Liste, ist der Termin direkt zugeordnet.
      </p>
    </>
  );
}
