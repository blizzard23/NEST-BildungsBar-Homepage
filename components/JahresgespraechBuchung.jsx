"use client";
import { useEffect, useRef, useState } from "react";
import {
  JG, uhrzeiten, endeVon, heuteBerlin, fruehesterTag, spaetesterTag,
  tagGesperrt, feiertag, datumLang, monatName, wochentag,
} from "@/lib/jahresgespraech";

/* Wunschtermin für das Jahresplanungsgespräch.
   Der Kalender zeigt bewusst KEINE Belegung: Alle wählbaren Werktage sehen
   gleich aus. Erst beim Absenden gleicht /api/jahresgespraech den Wunsch mit
   dem Microsoft-Kalender ab (inkl. Fahrzeit) und trägt ihn ein. */

const API = "/api/jahresgespraech";
const WT = ["Mo", "Di", "Mi", "Do", "Fr"];
const LEER = { unternehmen: "", name: "", email: "", telefon: "", adresse: "", nachricht: "", website: "" };

function monatVon(iso) {
  const [j, m] = iso.split("-").map(Number);
  return { j, m };
}

/* Wochen eines Monats, nur Mo–Fr: [[iso|null × 5], …] */
function wochen(j, m) {
  const tage = new Date(Date.UTC(j, m, 0)).getUTCDate();
  const zeilen = [];
  let zeile = null;
  for (let t = 1; t <= tage; t++) {
    const iso = `${j}-${String(m).padStart(2, "0")}-${String(t).padStart(2, "0")}`;
    const wt = wochentag(iso);
    if (wt === 0 || wt === 6) continue;
    if (!zeile || wt === 1) { zeile = [null, null, null, null, null]; zeilen.push(zeile); }
    zeile[wt - 1] = iso;
  }
  return zeilen;
}

function Icon({ d, size = 18 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d}
    </svg>
  );
}
const IcKalender = <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>;
const IcHaken = <path d="M20 6 9 17l-5-5" />;

export default function JahresgespraechBuchung() {
  const [heute, setHeute] = useState(null); // erst im Browser setzen (statische Seite)
  const [monat, setMonat] = useState(null);
  const [datum, setDatum] = useState("");
  const [uhrzeit, setUhrzeit] = useState("");
  const [f, setF] = useState(LEER);
  const [zustimmung, setZustimmung] = useState(false);
  const [phase, setPhase] = useState("auswahl"); // auswahl | senden | gebucht | angefragt
  const [hinweis, setHinweis] = useState(null);  // { art: "belegt" | "fehler" | "pruefen", … }
  const [abgelehnt, setAbgelehnt] = useState([]); // Wünsche, die nicht gingen ("datum uhrzeit")
  const [bestaetigt, setBestaetigt] = useState(null);
  const start = useRef(0);
  const box = useRef(null);
  const zeitRef = useRef(null);

  useEffect(() => {
    const h = heuteBerlin();
    setHeute(h);
    setMonat(monatVon(fruehesterTag(h)));
    start.current = Date.now();
  }, []);

  const feld = (name) => ({
    id: "jg-" + name,
    name,
    value: f[name],
    onChange: (e) => setF((alt) => ({ ...alt, [name]: e.target.value })),
  });

  const scrolle = (ref) => {
    const el = ref.current;
    if (!el) return;
    const ruhig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: ruhig ? "auto" : "smooth", block: "start" });
  };

  if (!heute || !monat) {
    return (
      <div className="jg-cal">
        <Leiste />
        <div className="jg-wunsch jg-wunsch--laden" aria-busy="true"><span className="jg-spinner" />Kalender wird geladen …</div>
      </div>
    );
  }

  const erster = monatVon(fruehesterTag(heute));
  const letzter = monatVon(spaetesterTag(heute));
  const monatIdx = monat.j * 12 + monat.m;
  const zurueckMoeglich = monatIdx > erster.j * 12 + erster.m;
  const weiterMoeglich = monatIdx < letzter.j * 12 + letzter.m;
  const blaettern = (n) => {
    const idx = monatIdx - 1 + n;
    setMonat({ j: Math.floor(idx / 12), m: (idx % 12) + 1 });
  };

  const waehleTag = (iso) => {
    setDatum(iso);
    if (abgelehnt.includes(iso + " " + uhrzeit)) setUhrzeit("");
    if (hinweis?.art === "pruefen") setHinweis(null);
  };

  async function senden({ anfrage = false, wunsch = null } = {}) {
    const d = wunsch ? wunsch.datum : datum;
    const z = wunsch ? wunsch.uhrzeit : uhrzeit;
    const fehlt = [];
    if (!d) fehlt.push("einen Tag");
    if (!z) fehlt.push("eine Uhrzeit");
    if (!f.unternehmen.trim()) fehlt.push("dein Unternehmen");
    if (!f.name.trim()) fehlt.push("deinen Namen");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) fehlt.push("eine gültige E-Mail");
    if (!f.adresse.trim()) fehlt.push("die Adresse für das Gespräch");
    if (!zustimmung) fehlt.push("deine Zustimmung zum Datenschutz");
    if (fehlt.length) {
      setHinweis({ art: "pruefen", text: "Bitte wähle bzw. ergänze noch " + fehlt.join(", ") + "." });
      return;
    }

    setPhase("senden");
    setHinweis(null);
    let res, daten = {};
    try {
      res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, datum: d, uhrzeit: z, anfrage, hp: f.website, t: Date.now() - start.current }),
      });
      daten = await res.json().catch(() => ({}));
    } catch {
      res = null;
    }

    if (res && res.ok && daten.ok) {
      setBestaetigt({ datum: d, uhrzeit: z });
      setPhase(daten.status === "gebucht" ? "gebucht" : "angefragt");
      requestAnimationFrame(() => scrolle(box));
      return;
    }
    setPhase("auswahl");
    if (daten.status === "belegt") {
      setAbgelehnt((alt) => alt.concat(d + " " + z));
      setUhrzeit("");
      setHinweis({ art: "belegt", datum: d, uhrzeit: z });
      requestAnimationFrame(() => scrolle(zeitRef));
      return;
    }
    setHinweis({
      art: "fehler",
      text: daten.error || "Das hat gerade nicht geklappt. Bitte versuch es gleich noch einmal oder schreib uns.",
    });
  }

  /* ---------- Bestätigung ---------- */
  if (phase === "gebucht" || phase === "angefragt") {
    const gebucht = phase === "gebucht";
    return (
      <div className="jg-cal" ref={box}>
        <Leiste />
        <div className="tb-success show jg-erfolg" role="status">
          <div className="tb-success-icon"><Icon d={IcHaken} size={34} /></div>
          <h3>{gebucht ? "Dein Termin steht!" : "Danke, dein Wunsch ist da!"}</h3>
          <p>
            {gebucht
              ? <>Wir haben dir eine Kalendereinladung an <b>{f.email}</b> geschickt. Nimm sie einfach an, dann steht das Gespräch auch in deinem Kalender.</>
              : <>Wir schauen in unseren Kalender und melden uns in Kürze per E-Mail bei dir, mit der Bestätigung oder einem Terminvorschlag.</>}
          </p>
          <div className="tb-recap">
            <div><b>{gebucht ? "Termin:" : "Wunschtermin:"}</b>{datumLang(bestaetigt.datum)}, {bestaetigt.uhrzeit}–{endeVon(bestaetigt.uhrzeit)} Uhr</div>
            <div><b>Ort:</b>{f.adresse}</div>
            <div><b>Unternehmen:</b>{f.unternehmen}</div>
          </div>
          <div className="tb-actions">
            <a className="bb-btn bb-btn--light" href="/kooperation">Zur Partnerseite</a>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Auswahl ---------- */
  const zeiten = uhrzeiten();
  const sendet = phase === "senden";
  const wunschText = datum && uhrzeit ? `${datumLang(datum)}, ${uhrzeit}–${endeVon(uhrzeit)} Uhr` : null;

  return (
    <div className="jg-cal" ref={box}>
      <Leiste />
      <form className="jg-wunsch" noValidate onSubmit={(e) => { e.preventDefault(); senden(); }}>

        {/* 1 · Tag */}
        <fieldset className="jg-schritt">
          <legend className="jg-schritt-h"><span className="jg-schritt-n">1</span>Wunschtag</legend>
          <div className="jg-monat">
            <div className="tb-cal-nav">
              <span className="tb-cal-month-label" aria-live="polite">{monatName(monat.m)} {monat.j}</span>
              <span className="tb-cal-arrows">
                <button type="button" className="tb-cal-btn" onClick={() => blaettern(-1)} disabled={!zurueckMoeglich} aria-label="Vorheriger Monat">‹</button>
                <button type="button" className="tb-cal-btn" onClick={() => blaettern(1)} disabled={!weiterMoeglich} aria-label="Nächster Monat">›</button>
              </span>
            </div>
            <div className="jg-monat-body">
              <div className="jg-wt" aria-hidden="true">{WT.map((w) => <span key={w}>{w}</span>)}</div>
              {wochen(monat.j, monat.m).map((zeile, i) => (
                <div className="jg-woche" key={i}>
                  {zeile.map((iso, k) => {
                    if (!iso) return <span key={k} className="jg-tag jg-tag--leer" aria-hidden="true" />;
                    const sperre = tagGesperrt(iso, heute);
                    const ft = feiertag(iso);
                    const gewaehlt = iso === datum;
                    return (
                      <button
                        key={iso}
                        type="button"
                        className={"jg-tag" + (sperre ? " jg-tag--aus" : "") + (gewaehlt ? " jg-tag--gewaehlt" : "")}
                        disabled={!!sperre}
                        aria-pressed={gewaehlt}
                        aria-label={datumLang(iso) + (ft ? " (Feiertag)" : sperre ? " (nicht wählbar)" : "")}
                        title={ft || undefined}
                        onClick={() => waehleTag(iso)}
                      >
                        <span className="jg-tag-n">{Number(iso.slice(8))}</span>
                        {ft && <span className="jg-tag-ft">Feiertag</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </fieldset>

        {/* 2 · Uhrzeit */}
        <fieldset className="jg-schritt" ref={zeitRef}>
          <legend className="jg-schritt-h"><span className="jg-schritt-n">2</span>Wunschzeit</legend>
          <p className="jg-schritt-p">Das Gespräch dauert {JG.dauerMin} Minuten und liegt zwischen {JG.ersterBeginn.replace(/^0/, "")} und {JG.letztesEnde} Uhr.</p>

          {hinweis?.art === "belegt" && (
            <div className="jg-hinweis jg-hinweis--belegt" role="alert">
              <b>Am {datumLang(hinweis.datum)} um {hinweis.uhrzeit} Uhr klappt es leider nicht.</b>
              <span>Wähl gern eine andere Uhrzeit oder einen anderen Tag, deine Angaben bleiben erhalten. Oder du lässt dir von uns einen Termin vorschlagen.</span>
              <button type="button" className="bb-btn bb-btn--light bb-btn--sm" disabled={sendet}
                onClick={() => senden({ anfrage: true, wunsch: { datum: hinweis.datum, uhrzeit: hinweis.uhrzeit } })}>
                Terminvorschlag von euch bekommen
              </button>
            </div>
          )}

          <div className="jg-zeiten">
            {zeiten.map((z) => {
              const nichtMoeglich = abgelehnt.includes(datum + " " + z);
              const aktiv = z === uhrzeit;
              return (
                <button
                  key={z}
                  type="button"
                  aria-pressed={aktiv}
                  className={"jg-zeit" + (aktiv ? " is-aktiv" : "") + (nichtMoeglich ? " is-aus" : "")}
                  disabled={!datum || nichtMoeglich}
                  title={nichtMoeglich ? "Zu dieser Zeit klappt es nicht" : undefined}
                  onClick={() => { setUhrzeit(z); if (hinweis?.art === "pruefen") setHinweis(null); }}
                >
                  {z}<small>bis {endeVon(z)}</small>
                </button>
              );
            })}
          </div>
          {!datum && <p className="jg-schritt-p jg-schritt-p--leise">Wähl zuerst einen Tag.</p>}
        </fieldset>

        {/* 3 · Daten */}
        <fieldset className="jg-schritt">
          <legend className="jg-schritt-h"><span className="jg-schritt-n">3</span>Deine Daten</legend>
          <div className="jg-felder">
            <div className="jg-feld"><label htmlFor="jg-unternehmen">Unternehmen</label><input {...feld("unternehmen")} type="text" autoComplete="organization" placeholder="Name deines Unternehmens" required /></div>
            <div className="jg-feld"><label htmlFor="jg-name">Ansprechperson</label><input {...feld("name")} type="text" autoComplete="name" placeholder="Vor- und Nachname" required /></div>
            <div className="jg-feld"><label htmlFor="jg-email">E-Mail</label><input {...feld("email")} type="email" autoComplete="email" placeholder="name@unternehmen.de" required /></div>
            <div className="jg-feld"><label htmlFor="jg-telefon">Telefon <small>optional</small></label><input {...feld("telefon")} type="tel" autoComplete="tel" placeholder="Für kurzfristige Rückfragen" /></div>
            <div className="jg-feld jg-feld--breit"><label htmlFor="jg-adresse">Wo findet das Gespräch statt?</label><input {...feld("adresse")} type="text" autoComplete="street-address" placeholder="Straße, PLZ und Ort" required /></div>
            <div className="jg-feld jg-feld--breit"><label htmlFor="jg-nachricht">Was sollen wir vorab wissen? <small>optional</small></label><textarea {...feld("nachricht")} placeholder="z. B. wie viele Azubis ihr 2027 sucht oder welche Themen euch wichtig sind" /></div>
          </div>
          {/* Honeypot (Spamschutz): für Menschen unsichtbar, Bots füllen es aus */}
          <div style={{ position: "absolute", left: "-9999px", top: "-9999px", height: 0, overflow: "hidden" }} aria-hidden="true">
            <label htmlFor="jg-website">Website</label><input {...feld("website")} type="text" tabIndex={-1} autoComplete="off" />
          </div>
          <label className="bb-check jg-check">
            <input type="checkbox" checked={zustimmung} onChange={(e) => setZustimmung(e.target.checked)} />
            <span>Ich stimme der Verarbeitung meiner Daten zur Terminabstimmung gemäß <a href="/datenschutz" target="_blank" rel="noopener">Datenschutzerklärung</a> zu.</span>
          </label>
        </fieldset>

        {/* Absenden */}
        <div className="jg-absenden">
          <div className="jg-absenden-info">
            <span className="jg-absenden-label"><Icon d={IcKalender} size={15} /> Dein Wunschtermin</span>
            <span className={"jg-absenden-wert" + (wunschText ? "" : " is-leer")}>{wunschText || "Noch kein Termin gewählt"}</span>
          </div>
          <button className="bb-btn bb-btn--gold" type="submit" disabled={sendet}>
            {sendet ? <><span className="jg-spinner jg-spinner--klein" /> Wird geprüft …</> : "Wunschtermin senden"}
          </button>
          {(hinweis?.art === "pruefen" || hinweis?.art === "fehler") && (
            <p className="tb-err" role="alert">
              {hinweis.text}
              {hinweis.art === "fehler" && <> Du erreichst uns auch unter <a href="mailto:info@nest-bildungsbar.de">info@nest-bildungsbar.de</a>.</>}
            </p>
          )}
        </div>
        <p className="jg-fein">Wir gleichen deinen Wunsch mit unserem Kalender ab. Passt er, bekommst du direkt eine Kalendereinladung per E-Mail.</p>
      </form>
    </div>
  );
}

function Leiste() {
  return (
    <div className="jg-cal-bar">
      <span className="jg-cal-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <span className="jg-cal-title"><Icon d={IcKalender} size={16} /> Wunschtermin wählen</span>
    </div>
  );
}
