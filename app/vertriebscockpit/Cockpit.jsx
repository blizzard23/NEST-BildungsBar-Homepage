"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GRUPPEN, OPTIONEN, gruppe, stadtAusOrt, stufe, zahl } from "@/lib/vertriebOptionen";

/* Vertriebscockpit. Aufbau nach Vorlagen auf Mobbin:
   - HubSpot Forecast: Ziel, Ist und Lücke als Kopfzeile über der Liste
   - Midday / Folk: wenige große Kennzahlen als Kacheln
   - Pipedrive „Pipeline health": Gesprächsstufen nebeneinander mit Anzahl
   - Twenty / HubSpot Deals: Liste links, Details im Seitenpanel rechts */

const de = (n, d = 0) =>
  Number(n || 0).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const zeitpunkt = (iso) =>
  iso
    ? new Date(iso).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "–";
const uhrzeit = (iso) => (iso ? new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "");

const STUFEN = OPTIONEN.gespraech;
const LEERER_FILTER = { q: "", gruppe: "", gespraech: "", kpi: "", status: "", stufe: "", stadt: "", paket: "", herkunft: "", sort: "beitrag" };
const MIT_DATEN_KEINE = "Noch ohne Vertriebsdaten";

/* abgeleitete Werte, die Liste, Filter und Kennzahlen gemeinsam nutzen */
function anreichern(p) {
  return {
    ...p,
    gruppe: gruppe(p),
    stufe: stufe(p),
    stadtEff: p.stadt || stadtAusOrt(p.bt?.ort),
    stadtAbgeleitet: !p.stadt && Boolean(stadtAusOrt(p.bt?.ort)),
    gespraechEff: p.gespraech || "offen",
    gutscheinEff: p.gutschein || "offen",
  };
}

const KPI_FILTER = {
  ws: (p) => zahl(p.ws27) > 0,
  gespraeche: (p) => p.gespraechEff === "geführt",
  gutscheine: (p) => p.gutscheinEff === "eingelöst",
  zusatz: (p) => zahl(p.zusatz) > 0,
};
const KPI_NAME = {
  ws: "mit Workshop",
  gespraeche: "Gespräch geführt",
  gutscheine: "Gutschein eingelöst",
  zusatz: "mit Zusatzplätzen",
};

/* ---------- Symbole ---------- */
const Ic = {
  pfeil: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="9 6 15 12 9 18" />
    </svg>
  ),
  zu: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  ),
  suche: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <line x1="16.5" y1="16.5" x2="21" y2="21" />
    </svg>
  ),
  export: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11" />
      <polyline points="7 10 12 15 17 10" />
      <path d="M5 19h14" />
    </svg>
  ),
  ziel: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="0.8" fill="currentColor" />
    </svg>
  ),
  raus: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
      <polyline points="10 8 6 12 10 16" />
      <line x1="6" y1="12" x2="16" y2="12" />
    </svg>
  ),
  haken: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="5 12.5 10 17 19 7" />
    </svg>
  ),
  link: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </svg>
  ),
};

/* ---------- Eingabefelder: speichern beim Verlassen, Esc verwirft ---------- */
function Eingabe({ wert, onFertig, zahlfeld, mehrzeilig, anzeige, ...rest }) {
  const zeigen = (v) => (v === null || v === undefined ? "" : anzeige ? anzeige(v) : v);
  const [entwurf, setEntwurf] = useState(zeigen(wert));
  const fokus = useRef(false);
  const abbruch = useRef(false);

  useEffect(() => {
    if (!fokus.current) setEntwurf(zeigen(wert));
  }, [wert]); // eslint-disable-line react-hooks/exhaustive-deps

  const unveraendert = () => {
    const neu = String(entwurf).trim();
    const alt = wert === null || wert === undefined ? "" : String(wert);
    if (zahlfeld && neu !== "" && alt !== "") return Number(neu.replace(",", ".")) === Number(alt);
    return neu === alt;
  };
  const fertig = () => {
    fokus.current = false;
    if (abbruch.current) {
      abbruch.current = false;
      return;
    }
    if (!unveraendert()) onFertig(String(entwurf).trim());
  };
  const tasten = (e) => {
    if (e.key === "Escape") {
      if (unveraendert()) return; // nichts zu verwerfen: Esc schließt das Panel
      e.preventDefault();
      abbruch.current = true;
      setEntwurf(zeigen(wert));
      e.currentTarget.blur();
    } else if (e.key === "Enter" && !mehrzeilig) {
      e.currentTarget.blur();
    }
  };
  const gemeinsam = {
    value: entwurf,
    onFocus: () => (fokus.current = true),
    onChange: (e) => setEntwurf(e.target.value),
    onBlur: fertig,
    onKeyDown: tasten,
    ...rest,
  };
  if (mehrzeilig) return <textarea {...gemeinsam} />;
  return zahlfeld ? <input type="number" min="0" inputMode="decimal" {...gemeinsam} /> : <input type="text" {...gemeinsam} />;
}

function Auswahl({ wert, optionen, leer, onWahl, ...rest }) {
  return (
    <select value={wert || ""} onChange={(e) => onWahl(e.target.value || null)} {...rest}>
      {leer !== undefined ? <option value="">{leer}</option> : null}
      {optionen.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

const GruppeMarke = ({ g }) => (
  <span className={`vc-gruppe vc-gruppe--${g}`}>
    {g !== "O" ? <b>{g}</b> : null}
    {GRUPPEN[g]}
  </span>
);

function Balken({ anteil, gold }) {
  return (
    <span className={`vc-balken${gold ? " vc-balken--gold" : ""}`} aria-hidden="true">
      <i style={{ width: `${Math.max(0, Math.min(100, anteil * 100))}%` }} />
    </span>
  );
}

/* ======================================================================= */

export default function Cockpit() {
  const [daten, setDaten] = useState(null);
  const [ladeFehler, setLadeFehler] = useState("");
  const [status, setStatus] = useState({ text: "Lade …", art: "" });
  const [filter, setFilter] = useState(LEERER_FILTER);
  const [offen, setOffen] = useState(null);
  const [zieleOffen, setZieleOffen] = useState(false);
  const ausstehend = useRef(0);
  const warteschlange = useRef(new Map());

  const laden = useCallback(async ({ still, statusBehalten } = {}) => {
    if (still && ausstehend.current > 0) return; // eigene Änderungen nicht mit altem Stand überschreiben
    try {
      const res = await fetch("/api/vertrieb", { cache: "no-store" });
      if (res.status === 401) {
        window.location.reload();
        return;
      }
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Laden fehlgeschlagen");
      if (still && ausstehend.current > 0) return;
      setDaten(j);
      setLadeFehler("");
      if (!statusBehalten) setStatus({ text: `Abgeglichen ${uhrzeit(j.stand?.abgerufen)}`, art: "ok" });
    } catch (err) {
      setLadeFehler(err.message || "Laden fehlgeschlagen");
      setStatus({ text: "Keine Verbindung", art: "fehler" });
    }
  }, []);

  // Erstes Laden, danach jede Minute und beim Zurückkehren in den Tab:
  // So erscheinen neue Unternehmen aus dem Bewerbungstool von selbst.
  useEffect(() => {
    laden();
    const t = setInterval(() => document.visibilityState === "visible" && laden({ still: true }), 60000);
    const sichtbar = () => document.visibilityState === "visible" && laden({ still: true });
    document.addEventListener("visibilitychange", sichtbar);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", sichtbar);
    };
  }, [laden]);

  const zeileSetzen = (firma, felder) =>
    setDaten((d) => d && { ...d, firmen: d.firmen.map((f) => (f.firma === firma ? { ...f, ...felder } : f)) });

  const speichern = useCallback((firma, feld, wert) => {
    zeileSetzen(firma, { [feld]: wert, hatDaten: true });
    ausstehend.current += 1;
    setStatus({ text: "Speichere …", art: "" });
    const schluessel = firma + "\u0000" + feld;
    const vorher = warteschlange.current.get(schluessel) || Promise.resolve();
    const p = vorher
      .then(async () => {
        const res = await fetch("/api/vertrieb", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ firma, feld, wert }),
        });
        if (res.status === 401) return window.location.reload();
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || "Nicht gespeichert");
        zeileSetzen(firma, { ...j.zeile, hatDaten: true });
        setStatus({ text: "Gespeichert", art: "ok" });
      })
      .catch((err) => {
        setStatus({ text: `${err.message} – bitte erneut versuchen`, art: "fehler" });
        laden({ statusBehalten: true }); // zeigt wieder den gespeicherten Stand
      })
      .finally(() => {
        ausstehend.current = Math.max(0, ausstehend.current - 1);
        if (warteschlange.current.get(schluessel) === p) warteschlange.current.delete(schluessel);
      });
    warteschlange.current.set(schluessel, p);
  }, [laden]);

  const panelZu = useCallback(() => setOffen(null), []);

  async function abmelden() {
    await fetch("/api/vertrieb/logout", { method: "POST" }).catch(() => {});
    window.location.reload();
  }

  const firmen = useMemo(() => (daten?.firmen || []).map(anreichern), [daten]);
  const ziele = daten?.ziele;

  /* ---------- Kennzahlen ---------- */
  const k = useMemo(() => {
    const summe = (f) => firmen.reduce((s, p) => s + zahl(p[f]), 0);
    const ws = summe("ws27");
    const zusatz = summe("zusatz");
    const stufen = Object.fromEntries(STUFEN.map((s) => [s, firmen.filter((p) => p.gespraechEff === s).length]));
    const gruppen = { A: 0, B: 0, C: 0, O: 0 };
    firmen.forEach((p) => gruppen[p.gruppe]++);
    return {
      ws,
      zusatz,
      partnerMitWs: firmen.filter(KPI_FILTER.ws).length,
      gespraeche: stufen["geführt"],
      gutscheine: firmen.filter(KPI_FILTER.gutscheine).length,
      stufen,
      gruppen,
      beitragMonat: summe("beitrag"),
      partner: firmen.filter((p) => zahl(p.beitrag) > 0).length,
      ohneDaten: firmen.filter((p) => !p.hatDaten).length,
      nurCockpit: firmen.filter((p) => !p.bt).length,
      ausBt: firmen.filter((p) => p.bt).length,
    };
  }, [firmen]);

  /* ---------- Filtern und Sortieren ---------- */
  const liste = useMemo(() => {
    const f = filter;
    const q = f.q.trim().toLowerCase();
    const treffer = firmen.filter((p) => {
      if (f.gruppe && p.gruppe !== f.gruppe) return false;
      if (f.gespraech && p.gespraechEff !== f.gespraech) return false;
      if (f.kpi && !KPI_FILTER[f.kpi](p)) return false;
      if (f.status && (f.status === "-" ? p.status : p.status !== f.status)) return false;
      if (f.stufe && p.stufe !== f.stufe) return false;
      if (f.stadt && (f.stadt === "-" ? p.stadtEff : p.stadtEff !== f.stadt)) return false;
      if (f.paket && (f.paket === "-" ? p.paket : p.paket !== f.paket)) return false;
      if (f.herkunft === "partner" && !(zahl(p.beitrag) > 0)) return false;
      if (f.herkunft === "ohne" && p.hatDaten) return false;
      if (f.herkunft === "cockpit" && p.bt) return false;
      if (q) {
        const heu = [p.firma, p.bt?.kontakt, p.bt?.email, p.bt?.ort, p.ansprech, p.branche, p.notiz, p.naechster_schritt, p.budget]
          .join(" ")
          .toLowerCase();
        if (!heu.includes(q)) return false;
      }
      return true;
    });
    const name = (a, b) => a.firma.localeCompare(b.firma, "de", { sensitivity: "base" });
    const sortierer = {
      name,
      beitrag: (a, b) => zahl(b.beitrag) - zahl(a.beitrag) || name(a, b),
      gruppe: (a, b) => a.gruppe.localeCompare(b.gruppe) || zahl(b.beitrag) - zahl(a.beitrag) || name(a, b),
      ws27: (a, b) => zahl(b.ws27) - zahl(a.ws27) || name(a, b),
      gespraech: (a, b) => STUFEN.indexOf(b.gespraechEff) - STUFEN.indexOf(a.gespraechEff) || name(a, b),
      geaendert: (a, b) => String(b.geaendert_am || "").localeCompare(String(a.geaendert_am || "")) || name(a, b),
    };
    return treffer.sort(sortierer[f.sort] || sortierer.beitrag);
  }, [firmen, filter]);

  const setF = (teil) => setFilter((f) => ({ ...f, ...teil }));
  const umschalten = (feld, wert) => setFilter((f) => ({ ...f, [feld]: f[feld] === wert ? "" : wert }));
  const filterAktiv = Object.entries(filter).some(([key, v]) => key !== "sort" && v);

  /* ---------- Export ---------- */
  function exportieren() {
    const kopf = [
      "Unternehmen", "Gruppe", "Status", "Preisstufe", "Beitrag mtl. (€)", `Workshops ${ziele.vorjahr}`, "Jahresgespräch",
      `Workshops ${ziele.jahr}`, "Paket", "Gutschein Explore", "Zusatzplätze Explore", "Standort", "Branche",
      "Ansprechperson Vertrieb", "Kontakt Bewerbungstool", "E-Mail Bewerbungstool", "Budget und Entscheider",
      "Nächster Schritt", "Notiz", "Im Bewerbungstool",
    ];
    const zelle = (v) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const zeilen = liste.map((p) => [
      p.firma, `${p.gruppe} ${GRUPPEN[p.gruppe]}`, p.status || "", p.stufe,
      p.beitrag !== null && p.beitrag !== undefined ? de(p.beitrag, 2) : "", p.ws26 ?? "", p.gespraechEff,
      p.ws27 ?? "", p.paket || "", p.gutscheinEff, p.zusatz ?? "", p.stadtEff || "", p.branche || "",
      p.ansprech || "", p.bt?.kontakt || "", p.bt?.email || "", p.budget || "", p.naechster_schritt || "",
      p.notiz || "", p.bt ? "ja" : "nein",
    ]);
    const csv = "﻿" + [kopf, ...zeilen].map((z) => z.map(zelle).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `Vertriebscockpit ${ziele.jahr}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
  }

  /* ---------- Zustände vor dem ersten Laden ---------- */
  if (!daten) {
    return (
      <main className="vc">
        <div className="vc-leerzustand">
          {ladeFehler ? (
            <>
              <p>Die Daten konnten nicht geladen werden: {ladeFehler}</p>
              <button type="button" className="vc-btn vc-btn--ink" onClick={() => laden()}>
                Erneut versuchen
              </button>
            </>
          ) : (
            <p>Lade Unternehmen aus dem Bewerbungstool …</p>
          )}
        </div>
      </main>
    );
  }

  const umsatz = k.ws * ziele.preisWorkshop + k.zusatz * ziele.preisZusatz;
  const umsatzZiel = ziele.workshops * ziele.preisWorkshop + ziele.zusatz * ziele.preisZusatz;
  const kacheln = [
    { id: "ws", label: `Workshops ${ziele.jahr}`, wert: k.ws, ziel: ziele.workshops },
    { id: "ws", label: "Partner mit Workshop", wert: k.partnerMitWs, ziel: ziele.partnerMitWorkshop, filterId: "ws2" },
    { id: "gespraeche", label: "Jahresgespräche geführt", wert: k.gespraeche, ziel: ziele.gespraeche },
    { id: "gutscheine", label: "Gutscheine eingelöst", wert: k.gutscheine, ziel: ziele.gutscheine },
    { id: "zusatz", label: "NEST Explore Zusatzplätze", wert: k.zusatz, ziel: ziele.zusatz },
  ];
  const aktuell = offen ? firmen.find((p) => p.firma === offen) : null;
  const btFirmen = firmen.filter((p) => p.bt);

  return (
    <main className="vc">
      {/* ---------- Kopf mit Zielen (Navy) ---------- */}
      <section className="vc-kopf">
        <div className="vc-wrap">
          <div className="vc-kopf-zeile">
            <div>
              <span className="vc-eyebrow">Intern · Vertrieb</span>
              <h1>Vertriebscockpit {ziele.jahr}</h1>
              <p className="vc-unter">
                {k.ausBt} Unternehmen aus dem Bewerbungstool
                {k.nurCockpit ? ` · ${k.nurCockpit} nur im Cockpit` : ""} · {k.partner} mit Partnerbeitrag (
                {de(k.beitragMonat, 2)} € im Monat)
              </p>
            </div>
            <div className="vc-kopf-aktionen">
              <span className={`vc-status vc-status--${status.art || "neutral"}`} role="status" aria-live="polite">
                {status.text}
              </span>
              <button type="button" className="vc-btn vc-btn--navy vc-btn--sm" onClick={() => setZieleOffen(true)}>
                {Ic.ziel}
                Ziele
              </button>
              <button type="button" className="vc-btn vc-btn--navy vc-btn--sm" onClick={exportieren}>
                {Ic.export}
                Export
              </button>
              <button type="button" className="vc-btn vc-btn--navy vc-btn--sm vc-btn--nurIcon" onClick={abmelden} title="Abmelden" aria-label="Abmelden">
                {Ic.raus}
              </button>
            </div>
          </div>

          <div className="vc-ziele">
            <div className="vc-umsatz">
              <span className="vc-label">Geplanter Umsatz aus Workshops und NEST Explore</span>
              <div className="vc-umsatz-zahl">{de(umsatz)} €</div>
              <div className="vc-umsatz-ziel">
                von <b>{de(umsatzZiel)} €</b> Ziel
                {umsatz < umsatzZiel ? (
                  <span className="vc-luecke">noch {de(umsatzZiel - umsatz)} € offen</span>
                ) : (
                  <span className="vc-luecke vc-luecke--ok">{Ic.haken}Ziel erreicht</span>
                )}
              </div>
              <Balken anteil={umsatzZiel ? umsatz / umsatzZiel : 0} gold />
              <small>
                Workshops {ziele.jahr} × {de(ziele.preisWorkshop)} € plus Zusatzplätze × {de(ziele.preisZusatz)} €
              </small>
            </div>

            <div className="vc-kacheln">
              {kacheln.map((kachel) => {
                const fertig = kachel.ziel > 0 && kachel.wert >= kachel.ziel;
                const aktiv = filter.kpi === kachel.id;
                return (
                  <button
                    key={kachel.filterId || kachel.id}
                    type="button"
                    className={`vc-kachel${fertig ? " is-fertig" : ""}${aktiv ? " is-aktiv" : ""}`}
                    aria-pressed={aktiv}
                    onClick={() => umschalten("kpi", kachel.id)}
                    title={`Liste filtern: ${KPI_NAME[kachel.id]}`}
                  >
                    <span className="vc-label">{kachel.label}</span>
                    <span className="vc-kachel-zahl">
                      {de(kachel.wert)}
                      <small> / {de(kachel.ziel)}</small>
                    </span>
                    <Balken anteil={kachel.ziel ? kachel.wert / kachel.ziel : 0} gold={!fertig} />
                    <span className="vc-kachel-rest">
                      {fertig ? (
                        <>
                          {Ic.haken}Ziel erreicht
                        </>
                      ) : (
                        `noch ${de(Math.max(0, kachel.ziel - kachel.wert))}`
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Gesprächs-Pipeline und Gruppen ---------- */}
      <section className="vc-wrap vc-ueberblick">
        <div className="vc-karte">
          <div className="vc-karte-kopf">
            <h2>Jahresgespräche</h2>
            <span>Klick auf eine Stufe filtert die Liste</span>
          </div>
          <div className="vc-pipeline">
            {STUFEN.map((s, i) => {
              const aktiv = filter.gespraech === s;
              return (
                <button
                  key={s}
                  type="button"
                  className={`vc-stufe vc-stufe--${i}${aktiv ? " is-aktiv" : ""}`}
                  aria-pressed={aktiv}
                  onClick={() => umschalten("gespraech", s)}
                >
                  <span className="vc-stufe-name">{s}</span>
                  <span className="vc-stufe-zahl">{k.stufen[s]}</span>
                  <Balken anteil={firmen.length ? k.stufen[s] / firmen.length : 0} />
                </button>
              );
            })}
          </div>
        </div>
        <div className="vc-karte">
          <div className="vc-karte-kopf">
            <h2>Gruppen</h2>
            <span>ergibt sich aus Status und Workshops {ziele.vorjahr}</span>
          </div>
          <div className="vc-gruppen">
            {["A", "B", "C", "O"].map((g) => {
              const aktiv = filter.gruppe === g;
              return (
                <button
                  key={g}
                  type="button"
                  className={`vc-gruppenknopf${aktiv ? " is-aktiv" : ""}`}
                  aria-pressed={aktiv}
                  onClick={() => umschalten("gruppe", g)}
                >
                  <GruppeMarke g={g} />
                  <b>{k.gruppen[g]}</b>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- Liste ---------- */}
      <section className="vc-wrap vc-liste">
        <div className="vc-werkzeug">
          <label className="vc-suche">
            {Ic.suche}
            <input
              type="search"
              value={filter.q}
              onChange={(e) => setF({ q: e.target.value })}
              placeholder="Unternehmen, Ansprechperson, Notiz …"
              aria-label="Suchen"
            />
          </label>
          <select value={filter.herkunft} onChange={(e) => setF({ herkunft: e.target.value })} aria-label="Herkunft">
            <option value="">Alle Unternehmen</option>
            <option value="partner">Mit Partnerbeitrag</option>
            <option value="ohne">{MIT_DATEN_KEINE} ({k.ohneDaten})</option>
            <option value="cockpit">Nur im Cockpit ({k.nurCockpit})</option>
          </select>
          <select value={filter.status} onChange={(e) => setF({ status: e.target.value })} aria-label="Status">
            <option value="">Alle Status</option>
            {OPTIONEN.status.map((o) => (
              <option key={o}>{o}</option>
            ))}
            <option value="-">ohne Status</option>
          </select>
          <select value={filter.stufe} onChange={(e) => setF({ stufe: e.target.value })} aria-label="Preisstufe">
            <option value="">Alle Preisstufen</option>
            {["Groß", "Mittel", "Klein", "Sonder", "Ohne Beitrag"].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          <select value={filter.stadt} onChange={(e) => setF({ stadt: e.target.value })} aria-label="Standort">
            <option value="">Alle Standorte</option>
            {OPTIONEN.stadt.map((o) => (
              <option key={o}>{o}</option>
            ))}
            <option value="-">ohne Standort</option>
          </select>
          <select value={filter.paket} onChange={(e) => setF({ paket: e.target.value })} aria-label="Paket">
            <option value="">Alle Pakete</option>
            {OPTIONEN.paket.map((o) => (
              <option key={o}>{o}</option>
            ))}
            <option value="-">Paket offen</option>
          </select>
        </div>

        <div className="vc-zeile-info">
          <span>
            <b>{liste.length}</b> von {firmen.length} Unternehmen
          </span>
          {filter.kpi ? (
            <button type="button" className="vc-chip" onClick={() => setF({ kpi: "" })}>
              {KPI_NAME[filter.kpi]} {Ic.zu}
            </button>
          ) : null}
          {filter.gespraech ? (
            <button type="button" className="vc-chip" onClick={() => setF({ gespraech: "" })}>
              Gespräch: {filter.gespraech} {Ic.zu}
            </button>
          ) : null}
          {filter.gruppe ? (
            <button type="button" className="vc-chip" onClick={() => setF({ gruppe: "" })}>
              Gruppe {filter.gruppe === "O" ? GRUPPEN.O : filter.gruppe} {Ic.zu}
            </button>
          ) : null}
          {filterAktiv ? (
            <button type="button" className="vc-textknopf" onClick={() => setFilter((f) => ({ ...LEERER_FILTER, sort: f.sort }))}>
              Alle Filter zurücksetzen
            </button>
          ) : null}
          <label className="vc-sortierung">
            <span>Sortierung</span>
            <select value={filter.sort} onChange={(e) => setF({ sort: e.target.value })}>
              <option value="beitrag">Beitrag</option>
              <option value="name">Name</option>
              <option value="gruppe">Gruppe</option>
              <option value="ws27">Workshops {ziele.jahr}</option>
              <option value="gespraech">Gesprächsstand</option>
              <option value="geaendert">Zuletzt geändert</option>
            </select>
          </label>
        </div>

        {!daten.stand?.basisVorhanden ? (
          <p className="vc-warnung">
            Der Basisdatensatz des Bewerbungstools fehlt in der Datenbank (bewerb_state, Schlüssel companies_base).
            Es erscheinen nur selbst angelegte Unternehmen.
          </p>
        ) : null}

        {liste.length ? (
          <>
            <div className="vc-tabelle-rahmen">
              <table className="vc-tabelle">
                <thead>
                  <tr>
                    <th>Unternehmen</th>
                    <th>Jahresgespräch</th>
                    <th className="vc-num">WS {ziele.vorjahr}</th>
                    <th className="vc-num">WS {ziele.jahr}</th>
                    <th>Paket</th>
                    <th>Gutschein</th>
                    <th className="vc-num">Zusatz&shy;plätze</th>
                    <th>Nächster Schritt</th>
                    <th>
                      <span className="vc-sr">Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {liste.map((p) => (
                    <Zeile key={p.firma} p={p} speichern={speichern} oeffnen={() => setOffen(p.firma)} aktiv={offen === p.firma} />
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="vc-karten">
              {liste.map((p) => (
                <li key={p.firma}>
                  <button type="button" className="vc-mkarte" onClick={() => setOffen(p.firma)}>
                    <span className="vc-mkarte-kopf">
                      <b>{p.firma}</b>
                      {Ic.pfeil}
                    </span>
                    <Meta p={p} />
                    <span className="vc-mkarte-fakten">
                      <GruppeMarke g={p.gruppe} />
                      <span className={`vc-stufenmarke vc-stufenmarke--${STUFEN.indexOf(p.gespraechEff)}`}>{p.gespraechEff}</span>
                      <span>
                        WS {ziele.jahr}: <b>{p.ws27 ?? "–"}</b>
                      </span>
                    </span>
                    {p.naechster_schritt ? <span className="vc-mkarte-next">{p.naechster_schritt}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="vc-leer">
            <p>Kein Unternehmen passt zu diesen Filtern.</p>
            <button type="button" className="vc-btn vc-btn--rand vc-btn--sm" onClick={() => setFilter((f) => ({ ...LEERER_FILTER, sort: f.sort }))}>
              Filter zurücksetzen
            </button>
          </div>
        )}
        <p className="vc-hinweis">
          {Ic.link}
          <span>
            Die Unternehmen kommen aus dem Bewerbungstool. Neue Unternehmen dort anlegen, sie erscheinen hier automatisch
            (Abgleich jede Minute und beim Zurückkehren in diesen Tab).
          </span>
        </p>
        <p className="vc-fuss">
          Gruppe und Preisstufe ergeben sich automatisch aus Status, Workshops {ziele.vorjahr} und Beitrag. Standorte in
          Grau stammen aus der Adresse im Bewerbungstool. Stand Bewerbungstool: {zeitpunkt(daten.stand?.bewerbungstool)}.
        </p>
      </section>

      {aktuell ? (
        <Panel
          p={aktuell}
          ziele={ziele}
          speichern={speichern}
          schliessen={panelZu}
          btFirmen={btFirmen}
          neuLaden={laden}
          setStatus={setStatus}
          setOffen={setOffen}
        />
      ) : null}
      {zieleOffen ? (
        <ZieleDialog
          ziele={ziele}
          schliessen={() => setZieleOffen(false)}
          gespeichert={(z) => {
            setDaten((d) => ({ ...d, ziele: z }));
            setStatus({ text: "Ziele gespeichert", art: "ok" });
          }}
        />
      ) : null}
    </main>
  );
}

/* ---------- Zeile der Tabelle ---------- */
function Meta({ p }) {
  return (
    <span className="vc-meta">
      {p.hatDaten || zahl(p.beitrag) > 0 ? (
        zahl(p.beitrag) > 0 ? (
          <>
            {p.stufe} · {de(p.beitrag, 2)} € mtl.
          </>
        ) : (
          "Ohne Beitrag"
        )
      ) : (
        <em>noch keine Vertriebsdaten</em>
      )}
      {p.stadtEff ? <> · {p.stadtEff}</> : null}
      {!p.bt ? <span className="vc-marke-cockpit">Nur im Cockpit</span> : null}
    </span>
  );
}

function Zeile({ p, speichern, oeffnen, aktiv }) {
  const s = (feld) => (wert) => speichern(p.firma, feld, wert);
  const zahlS = (feld) => (wert) => speichern(p.firma, feld, wert === "" ? null : Number(String(wert).replace(",", ".")));
  const n = p.firma;
  return (
    <tr className={aktiv ? "is-aktiv" : undefined}>
      <td className="vc-name">
        <button type="button" onClick={oeffnen} aria-label={`Details zu ${n}`}>
          {n}
        </button>
        <span className="vc-name-unten">
          {p.gruppe !== "O" ? <GruppeMarke g={p.gruppe} /> : null}
          <Meta p={p} />
        </span>
      </td>
      <td>
        <Auswahl
          className={`vc-stufenwahl vc-stufenmarke--${STUFEN.indexOf(p.gespraechEff)}`}
          wert={p.gespraechEff}
          optionen={STUFEN}
          onWahl={s("gespraech")}
          aria-label={`Jahresgespräch ${n}`}
        />
      </td>
      <td className="vc-num">
        <Eingabe zahlfeld wert={p.ws26} onFertig={zahlS("ws26")} aria-label={`Workshops Vorjahr ${n}`} />
      </td>
      <td className="vc-num">
        <Eingabe zahlfeld wert={p.ws27} onFertig={zahlS("ws27")} aria-label={`Workshops ${n}`} />
      </td>
      <td>
        <Auswahl wert={p.paket} optionen={OPTIONEN.paket} leer="–" onWahl={s("paket")} aria-label={`Paket ${n}`} />
      </td>
      <td>
        <Auswahl
          className={p.gutscheinEff === "eingelöst" ? "is-ok" : undefined}
          wert={p.gutscheinEff}
          optionen={OPTIONEN.gutschein}
          onWahl={s("gutschein")}
          aria-label={`Gutschein ${n}`}
        />
      </td>
      <td className="vc-num">
        <Eingabe zahlfeld wert={p.zusatz} onFertig={zahlS("zusatz")} aria-label={`Zusatzplätze ${n}`} />
      </td>
      <td className="vc-next">
        <Eingabe wert={p.naechster_schritt} onFertig={s("naechster_schritt")} placeholder="Was steht als Nächstes an?" aria-label={`Nächster Schritt ${n}`} />
      </td>
      <td className="vc-auf">
        <button type="button" onClick={oeffnen} aria-label={`Details zu ${n} öffnen`} title="Details">
          {Ic.pfeil}
        </button>
      </td>
    </tr>
  );
}

/* ---------- Seitenpanel mit allen Feldern ---------- */
function Panel({ p, ziele, speichern, schliessen, btFirmen, neuLaden, setStatus, setOffen }) {
  const zuRef = useRef(null);
  const vorherFokus = useRef(null);
  const [ziel, setZiel] = useState("");
  const [loeschenScharf, setLoeschenScharf] = useState(false);
  const [arbeitet, setArbeitet] = useState(false);

  useEffect(() => {
    vorherFokus.current = document.activeElement;
    zuRef.current?.focus();
    const esc = (e) => e.key === "Escape" && !e.defaultPrevented && schliessen();
    document.addEventListener("keydown", esc);
    document.body.classList.add("vc-panel-offen");
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.classList.remove("vc-panel-offen");
      vorherFokus.current?.focus?.();
    };
  }, [schliessen]);

  useEffect(() => {
    setZiel("");
    setLoeschenScharf(false);
  }, [p.firma]);

  const s = (feld) => (wert) => speichern(p.firma, feld, wert);
  const zahlS = (feld) => (wert) => speichern(p.firma, feld, wert === "" ? null : Number(String(wert).replace(",", ".")));
  const kandidaten = btFirmen.filter((f) => f.firma !== p.firma);
  const freie = kandidaten.filter((f) => !f.hatDaten);
  const belegte = kandidaten.filter((f) => f.hatDaten);

  async function verknuepfen() {
    if (!ziel || arbeitet) return;
    setArbeitet(true);
    try {
      const res = await fetch("/api/vertrieb/verknuepfen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ von: p.firma, nach: ziel }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Verknüpfen fehlgeschlagen");
      await neuLaden();
      setOffen(ziel);
      setStatus({ text: `Mit „${ziel}" verknüpft`, art: "ok" });
    } catch (err) {
      setStatus({ text: err.message, art: "fehler" });
    }
    setArbeitet(false);
  }

  async function entfernen() {
    if (!loeschenScharf) return setLoeschenScharf(true);
    setArbeitet(true);
    try {
      const res = await fetch(`/api/vertrieb?firma=${encodeURIComponent(p.firma)}`, { method: "DELETE" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Löschen fehlgeschlagen");
      schliessen();
      await neuLaden();
      setStatus({ text: "Aus dem Cockpit entfernt", art: "ok" });
    } catch (err) {
      setStatus({ text: err.message, art: "fehler" });
      setArbeitet(false);
    }
  }

  const zielAuswahl = (
    <div className="vc-verknuepfen">
      <select value={ziel} onChange={(e) => setZiel(e.target.value)} aria-label="Unternehmen im Bewerbungstool">
        <option value="">Unternehmen im Bewerbungstool wählen …</option>
        {freie.length ? (
          <optgroup label={MIT_DATEN_KEINE}>
            {freie.map((f) => (
              <option key={f.firma}>{f.firma}</option>
            ))}
          </optgroup>
        ) : null}
        {belegte.length ? (
          <optgroup label="Mit Vertriebsdaten (nur leere Felder werden ergänzt)">
            {belegte.map((f) => (
              <option key={f.firma}>{f.firma}</option>
            ))}
          </optgroup>
        ) : null}
      </select>
      <button type="button" className="vc-btn vc-btn--ink vc-btn--sm" disabled={!ziel || arbeitet} onClick={verknuepfen}>
        {p.bt ? "Daten übertragen" : "Verknüpfen"}
      </button>
    </div>
  );

  return (
    <>
      <div className="vc-panel-hg" onClick={schliessen} aria-hidden="true" />
      <aside className="vc-panel" role="dialog" aria-modal="true" aria-labelledby="vc-panel-titel">
        <div className="vc-panel-kopf">
          <div>
            <h2 id="vc-panel-titel">{p.firma}</h2>
            <div className="vc-panel-marken">
              <GruppeMarke g={p.gruppe} />
              <span className="vc-stufe-text">{p.stufe}</span>
              {p.bt ? (
                <span className="vc-quelle">{p.bt.eigen ? "Im Bewerbungstool angelegt" : "Aus dem Bewerbungstool"}</span>
              ) : (
                <span className="vc-marke-cockpit">Nur im Cockpit</span>
              )}
            </div>
          </div>
          <button type="button" ref={zuRef} className="vc-zu" onClick={schliessen} aria-label="Schließen">
            {Ic.zu}
          </button>
        </div>

        <div className="vc-panel-inhalt">
          {p.bt ? (
            <section className="vc-abschnitt">
              <h3>Kontakt im Bewerbungstool</h3>
              <dl className="vc-fakten">
                <div>
                  <dt>Ansprechperson</dt>
                  <dd>{p.bt.kontakt || "–"}</dd>
                </div>
                <div>
                  <dt>E-Mail</dt>
                  <dd>{p.bt.email ? <a href={`mailto:${p.bt.email}`}>{p.bt.email}</a> : "–"}</dd>
                </div>
                <div>
                  <dt>Ort</dt>
                  <dd>{p.bt.ort || "–"}</dd>
                </div>
              </dl>
              <p className="vc-klein">Änderungen an diesen Angaben bitte im Bewerbungstool vornehmen.</p>
            </section>
          ) : (
            <section className="vc-abschnitt vc-abschnitt--hinweis">
              <h3>Nicht im Bewerbungstool</h3>
              <p className="vc-klein">
                Dieses Unternehmen gibt es nur im Cockpit. Lege es im Bewerbungstool an oder verknüpfe es mit einem
                vorhandenen Eintrag, damit Kontaktdaten und Liste zusammenpassen.
              </p>
              {zielAuswahl}
            </section>
          )}

          <section className="vc-abschnitt">
            <h3>Partnerschaft</h3>
            <div className="vc-raster">
              <label className="vc-feld">
                <span>Beitrag mtl. in €</span>
                <Eingabe zahlfeld step="0.01" wert={p.beitrag} anzeige={(v) => Number(v).toFixed(2)} onFertig={zahlS("beitrag")} />
              </label>
              <label className="vc-feld">
                <span>Status</span>
                <Auswahl wert={p.status} optionen={OPTIONEN.status} leer="ohne Status" onWahl={s("status")} />
              </label>
              <label className="vc-feld">
                <span>Standort</span>
                <Auswahl
                  wert={p.stadtEff}
                  optionen={OPTIONEN.stadt}
                  leer="–"
                  onWahl={s("stadt")}
                  className={p.stadtAbgeleitet ? "is-abgeleitet" : undefined}
                />
                {p.stadtAbgeleitet ? <small>aus der Adresse im Bewerbungstool</small> : null}
              </label>
              <label className="vc-feld">
                <span>Paket</span>
                <Auswahl wert={p.paket} optionen={OPTIONEN.paket} leer="–" onWahl={s("paket")} />
              </label>
            </div>
          </section>

          <section className="vc-abschnitt">
            <h3>Planung {ziele.jahr}</h3>
            <div className="vc-feld">
              <span>Jahresgespräch</span>
              <div className="vc-segmente" role="radiogroup" aria-label="Jahresgespräch">
                {STUFEN.map((st, i) => (
                  <button
                    key={st}
                    type="button"
                    role="radio"
                    aria-checked={p.gespraechEff === st}
                    className={`vc-segment${p.gespraechEff === st ? ` is-aktiv vc-stufenmarke--${i}` : ""}`}
                    onClick={() => p.gespraechEff !== st && speichern(p.firma, "gespraech", st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
            <div className="vc-raster vc-raster--3">
              <label className="vc-feld">
                <span>Workshops {ziele.vorjahr}</span>
                <Eingabe zahlfeld wert={p.ws26} onFertig={zahlS("ws26")} />
              </label>
              <label className="vc-feld">
                <span>Workshops {ziele.jahr}</span>
                <Eingabe zahlfeld wert={p.ws27} onFertig={zahlS("ws27")} />
              </label>
              <label className="vc-feld">
                <span>Zusatzplätze Explore</span>
                <Eingabe zahlfeld wert={p.zusatz} onFertig={zahlS("zusatz")} />
              </label>
            </div>
            <div className="vc-feld">
              <span>Gutschein NEST Explore</span>
              <div className="vc-segmente" role="radiogroup" aria-label="Gutschein">
                {OPTIONEN.gutschein.map((g) => (
                  <button
                    key={g}
                    type="button"
                    role="radio"
                    aria-checked={p.gutscheinEff === g}
                    className={`vc-segment${p.gutscheinEff === g ? ` is-aktiv${g === "eingelöst" ? " vc-stufenmarke--3" : ""}` : ""}`}
                    onClick={() => p.gutscheinEff !== g && speichern(p.firma, "gutschein", g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
            <label className="vc-feld">
              <span>Nächster Schritt</span>
              <Eingabe wert={p.naechster_schritt} onFertig={s("naechster_schritt")} placeholder="Was steht als Nächstes an?" maxLength={500} />
            </label>
          </section>

          <section className="vc-abschnitt">
            <h3>Notizen</h3>
            <div className="vc-raster">
              <label className="vc-feld">
                <span>Branche</span>
                <Eingabe wert={p.branche} onFertig={s("branche")} maxLength={200} />
              </label>
              <label className="vc-feld">
                <span>Ansprechperson Vertrieb</span>
                <Eingabe wert={p.ansprech} onFertig={s("ansprech")} maxLength={300} />
              </label>
            </div>
            <label className="vc-feld">
              <span>Budget und Entscheider</span>
              <Eingabe wert={p.budget} onFertig={s("budget")} maxLength={500} />
            </label>
            <label className="vc-feld">
              <span>Notiz</span>
              <Eingabe mehrzeilig wert={p.notiz} onFertig={s("notiz")} maxLength={5000} rows={4} />
            </label>
          </section>

          <section className="vc-abschnitt vc-abschnitt--leise">
            <p className="vc-klein">
              Zuletzt geändert: {p.hatDaten ? zeitpunkt(p.geaendert_am) : "noch nie"}. Alles wird beim Verlassen eines
              Feldes gespeichert.
            </p>
            {p.bt && p.hatDaten ? (
              <details className="vc-details">
                <summary>Zuordnung korrigieren</summary>
                <p className="vc-klein">
                  Gehören diese Vertriebsdaten zu einem anderen Unternehmen im Bewerbungstool? Dann hier übertragen.
                </p>
                {zielAuswahl}
              </details>
            ) : null}
            {!p.bt ? (
              <button type="button" className="vc-btn vc-btn--gefahr vc-btn--sm" onClick={entfernen} disabled={arbeitet}>
                {loeschenScharf ? "Wirklich entfernen?" : "Aus dem Cockpit entfernen"}
              </button>
            ) : null}
          </section>
        </div>
      </aside>
    </>
  );
}

/* ---------- Ziele anpassen ---------- */
const ZIEL_EINGABEN = [
  ["preisWorkshop", "Preis je Workshop (€)"],
  ["preisZusatz", "Preis je Zusatzplatz (€)"],
  ["workshops", "Ziel Workshops"],
  ["partnerMitWorkshop", "Ziel Partner mit Workshop"],
  ["gespraeche", "Ziel Jahresgespräche geführt"],
  ["gutscheine", "Ziel Gutscheine eingelöst"],
  ["zusatz", "Ziel Zusatzplätze"],
];

function ZieleDialog({ ziele, schliessen, gespeichert }) {
  const [werte, setWerte] = useState(ziele);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(false);
  const ref = useRef(null);

  // Kein close() beim Aufräumen: Das löst onClose aus und würde den Dialog
  // im React-Strict-Mode sofort wieder schließen. Beim Entfernen aus dem DOM
  // schließt er sich ohnehin.
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function sichern(e) {
    e.preventDefault();
    setLaedt(true);
    setFehler("");
    try {
      const res = await fetch("/api/vertrieb/ziele", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ziele: werte }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Nicht gespeichert");
      gespeichert(j.ziele);
      schliessen();
    } catch (err) {
      setFehler(err.message);
      setLaedt(false);
    }
  }

  const umsatzZiel = zahl(werte.workshops) * zahl(werte.preisWorkshop) + zahl(werte.zusatz) * zahl(werte.preisZusatz);

  return (
    <dialog ref={ref} className="vc-dialog" onClose={schliessen} aria-labelledby="vc-ziele-titel">
      <form onSubmit={sichern}>
        <div className="vc-panel-kopf">
          <h2 id="vc-ziele-titel">Ziele {ziele.jahr}</h2>
          <button type="button" className="vc-zu" onClick={schliessen} aria-label="Schließen">
            {Ic.zu}
          </button>
        </div>
        <div className="vc-raster">
          {ZIEL_EINGABEN.map(([key, label]) => (
            <label key={key} className="vc-feld">
              <span>{label}</span>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={werte[key]}
                onChange={(e) => setWerte((w) => ({ ...w, [key]: e.target.value }))}
              />
            </label>
          ))}
        </div>
        <p className="vc-dialog-summe">
          Umsatzziel: <b>{de(umsatzZiel)} €</b>
          <small>Workshops × Preis plus Zusatzplätze × Preis</small>
        </p>
        {fehler ? (
          <p className="vc-login-fehler" role="alert">
            {fehler}
          </p>
        ) : null}
        <div className="vc-dialog-aktionen">
          <button type="button" className="vc-btn vc-btn--rand vc-btn--sm" onClick={schliessen}>
            Abbrechen
          </button>
          <button type="submit" className="vc-btn vc-btn--gold vc-btn--sm" disabled={laedt}>
            {laedt ? "Speichere …" : "Ziele speichern"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
