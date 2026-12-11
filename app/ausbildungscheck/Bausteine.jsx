"use client";

import { useEffect, useRef } from "react";
import { MONATE } from "@/lib/ausbildungscheck";

/* Bedienelemente fürs Tablet: große Tippflächen, alles sofort gespeichert. */

export const Ic = {
  zurueck: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="15 6 9 12 15 18" />
    </svg>
  ),
  weiter: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="9 6 15 12 9 18" />
    </svg>
  ),
  haken: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="5 12.5 10 17 19 7" />
    </svg>
  ),
  zu: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  ),
  plus: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  ),
  minus: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  ),
  suche: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <line x1="16.5" y1="16.5" x2="21" y2="21" />
    </svg>
  ),
  drucken: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 9V3h10v6" />
      <rect x="3" y="9" width="18" height="8" rx="2" />
      <path d="M7 14h10v7H7z" />
    </svg>
  ),
  export: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11" />
      <polyline points="7 10 12 15 17 10" />
      <path d="M5 19h14" />
    </svg>
  ),
  raus: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
      <polyline points="10 8 6 12 10 16" />
      <line x1="6" y1="12" x2="16" y2="12" />
    </svg>
  ),
  stern: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z" />
    </svg>
  ),
  uhr: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <polyline points="12 7.5 12 12 15 14" />
    </svg>
  ),
  kalender: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M16 3v4M8 3v4M3.5 10h17" />
    </svg>
  ),
  kopie: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </svg>
  ),
  stift: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <line x1="13.5" y1="6.5" x2="17.5" y2="10.5" />
    </svg>
  ),
  neu: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <polyline points="20 4 20 11 13 11" />
    </svg>
  ),
  extern: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4h6v6" />
      <line x1="20" y1="4" x2="11" y2="13" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  ),
};

/* Skala 1–5: 1 = läuft schlecht, 5 = läuft sehr gut. Nochmal tippen hebt die Wahl auf. */
export function Skala({ wert, onWahl, links, rechts, label }) {
  return (
    <div className="ac-skala-block">
      <div className="ac-skala" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={wert === n}
            className={`ac-skala-knopf ac-skala-knopf--${n}${wert === n ? " is-an" : ""}`}
            onClick={() => onWahl(wert === n ? null : n)}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="ac-skala-enden" aria-hidden="true">
        <span>{links}</span>
        <span>{rechts}</span>
      </div>
    </div>
  );
}

/* Auswahl-Chips: einzeln (wert = String) oder mehrfach (wert = Array) */
export function Chips({ optionen, wert, onWahl, mehrfach = false, label, anzeige }) {
  const liste = Array.isArray(wert) ? wert : [];
  const an = (o) => (mehrfach ? liste.includes(o) : wert === o);
  const tippen = (o) => {
    if (mehrfach) onWahl(an(o) ? liste.filter((x) => x !== o) : [...liste, o]);
    else onWahl(an(o) ? null : o);
  };
  return (
    <div className="ac-chips" role="group" aria-label={label}>
      {optionen.map((o) => (
        <button key={String(o)} type="button" aria-pressed={an(o)} className={`ac-chip${an(o) ? " is-an" : ""}`} onClick={() => tippen(o)}>
          {an(o) && mehrfach ? Ic.haken : null}
          {anzeige ? anzeige(o) : o}
        </button>
      ))}
    </div>
  );
}

export function MonatsWahl({ wert, onWahl, label }) {
  const monate = MONATE.map((_, i) => i + 1);
  return <Chips optionen={monate} wert={wert || []} onWahl={onWahl} mehrfach label={label} anzeige={(m) => MONATE[m - 1]} />;
}

/* Zahl mit Plus/Minus – auf dem Tablet schneller als die Bildschirmtastatur */
export function ZahlFeld({ label, wert, onWert, max = 9999, klein = false, id }) {
  const v = wert === null || wert === undefined ? "" : wert;
  const setze = (n) => onWert(n === "" || n === null ? null : Math.max(0, Math.min(max, n)));
  return (
    <div className={`ac-zahl${klein ? " ac-zahl--klein" : ""}`}>
      {label ? <label htmlFor={id}>{label}</label> : null}
      <div className="ac-zahl-feld">
        <button type="button" aria-label={`${label || "Anzahl"} verringern`} onClick={() => setze(Math.max(0, (Number(v) || 0) - 1))} disabled={!v}>
          {Ic.minus}
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={v}
          placeholder="–"
          onChange={(e) => {
            const t = e.target.value.replace(/\D/g, "");
            setze(t === "" ? null : Number(t));
          }}
        />
        <button type="button" aria-label={`${label || "Anzahl"} erhöhen`} onClick={() => setze((Number(v) || 0) + 1)}>
          {Ic.plus}
        </button>
      </div>
    </div>
  );
}

/* Notizfeld, das mitwächst */
export function Notiz({ wert, onWert, platzhalter = "Notiz …", label }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [wert]);
  return (
    <textarea
      ref={ref}
      className="ac-notiz"
      rows={1}
      value={wert || ""}
      placeholder={platzhalter}
      aria-label={label || platzhalter}
      onChange={(e) => onWert(e.target.value)}
    />
  );
}

export function TextFeld({ label, wert, onWert, platzhalter, id }) {
  return (
    <div className="ac-feld">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" value={wert || ""} placeholder={platzhalter} onChange={(e) => onWert(e.target.value)} />
    </div>
  );
}
