"use client";
import { useEffect, useRef, useState } from "react";
import {
  JG, uhrzeiten, endeVon, heuteBerlin, fruehesterTag, spaetesterTag,
  tagGesperrt, datumLang, datumKurz,
} from "@/lib/jahresgespraech";
import FirmenAuswahl from "@/app/partner-portal/FirmenAuswahl";

/* Wunschtermin für das Jahresplanungsgespräch.
   Es gibt KEINEN Kalender mit Belegung: nur ein Feld für den Wunschtermin
   (Datum + Uhrzeit) und einen Prüfen-Button. /api/jahresgespraech gleicht den
   Wunsch mit dem Microsoft-Kalender ab (inkl. Fahrzeit) und meldet nur
   "frei" oder "nicht frei". Ist er frei, erscheint das Formular zum Buchen.
   Ist er nicht frei, zeigt die Seite bis zu drei freie Alternativen (erst
   derselbe Tag, dann dieselbe Woche, dann die Folgewochen); ein Klick
   übernimmt sie direkt zum Buchen.
   Das Unternehmen wählt der Partner wie bei der Registrierung im Partner-
   Portal aus einer Vorschlagsliste (NEST-Partner aus dem Bewerbungstool);
   damit ist die Buchung im Ausbildungscheck direkt dem Unternehmen
   zugeordnet, und die hinterlegte Firmenanschrift steht schon im Feld
   "Wo findet das Gespräch statt?" (änderbar). Freitext bleibt möglich. */

const API = "/api/jahresgespraech";
const LEER = { unternehmen: "", name: "", email: "", telefon: "", adresse: "", nachricht: "", website: "" };

function Icon({ d, size = 18 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d}
    </svg>
  );
}
const IcKalender = <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>;
const IcHaken = <path d="M20 6 9 17l-5-5" />;
const IcX = <path d="M18 6 6 18M6 6l12 12" />;
const IcInfo = <><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></>;

/* Warum ein Datum nicht geht – als Satz für den Partner (null = geht). */
function datumsHinweis(iso, heute) {
  const sperre = tagGesperrt(iso, heute);
  if (!sperre) return null;
  if (sperre === "ungültig") return "Bitte gib ein gültiges Datum ein.";
  if (sperre === "außerhalb") {
    return iso < fruehesterTag(heute)
      ? `Termine sind frühestens ab ${datumLang(fruehesterTag(heute))} möglich.`
      : `Termine sind höchstens bis ${datumLang(spaetesterTag(heute))} möglich.`;
  }
  if (sperre === "Wochenende") return "Am Wochenende finden keine Gespräche statt. Bitte wähl einen Tag von Montag bis Freitag.";
  return `${datumLang(iso)} ist ein Feiertag (${sperre}).`;
}

export default function JahresgespraechBuchung() {
  const [heute, setHeute] = useState(null); // erst im Browser setzen (statische Seite)
  const [datum, setDatum] = useState("");
  const [uhrzeit, setUhrzeit] = useState("");
  const [pruefung, setPruefung] = useState(null); // { status, datum, uhrzeit, text? }
  const [modus, setModus] = useState(null);       // null | "buchen" | "anfrage" | "wunsch"
  const [eingabeFehler, setEingabeFehler] = useState("");
  const [f, setF] = useState(LEER);
  const [zustimmung, setZustimmung] = useState(false);
  const [phase, setPhase] = useState("eingabe");   // eingabe | senden | gebucht | angefragt
  const [hinweis, setHinweis] = useState(null);  // { text, kontakt }
  const [bestaetigt, setBestaetigt] = useState(null);
  const [firmen, setFirmen] = useState([]);       // Vorschläge fürs Unternehmen-Feld
  const [firmaId, setFirmaId] = useState(null);   // gewählter Partner (oder null = Freitext)
  const [autoAdresse, setAutoAdresse] = useState(""); // zuletzt automatisch eingetragene Anschrift
  const start = useRef(0);
  const box = useRef(null);
  const ergebnisRef = useRef(null);
  const datenRef = useRef(null);

  useEffect(() => {
    setHeute(heuteBerlin());
    start.current = Date.now();
    // Partnerliste fürs Unternehmen-Feld; ohne Liste bleibt es ein normales Textfeld
    fetch(API)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!Array.isArray(d?.firmen)) return;
        setFirmen(d.firmen.map((x) => ({ key: x.id, name: x.name, alias: x.alias || [], adresse: x.adresse || "", partnerId: x.id, ref: null, count: 0 })));
      })
      .catch(() => {});
  }, []);

  const scrolle = (ref) => requestAnimationFrame(() => {
    const el = ref.current;
    if (!el) return;
    const ruhig = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: ruhig ? "auto" : "smooth", block: "nearest" });
  });

  const feld = (name) => ({
    id: "jg-" + name,
    name,
    value: f[name],
    onChange: (e) => setF((alt) => ({ ...alt, [name]: e.target.value })),
  });

  /* Unternehmen aus der Liste gewählt: Anschrift eintragen, wenn das Feld leer
     ist oder noch die automatisch eingetragene Anschrift enthält – selbst
     Eingetipptes wird nie überschrieben. */
  function firmaWaehlen(v) {
    const ersetzbar = !f.adresse.trim() || f.adresse === autoAdresse;
    setFirmaId(v.partnerId);
    if (ersetzbar) {
      setF((alt) => ({ ...alt, unternehmen: v.name, adresse: v.adresse || "" }));
      setAutoAdresse(v.adresse || "");
    } else {
      setF((alt) => ({ ...alt, unternehmen: v.name }));
    }
  }

  /* Freitext im Unternehmen-Feld: Auswahl aufheben; eine automatisch
     eingetragene, unveränderte Anschrift gehört zum alten Unternehmen und geht mit. */
  function firmaTippen(text) {
    setFirmaId(null);
    setF((alt) => ({ ...alt, unternehmen: text, adresse: autoAdresse && alt.adresse === autoAdresse ? "" : alt.adresse }));
    setAutoAdresse("");
  }

  // Neuer Wunsch -> altes Ergebnis verwerfen (Eingaben im Formular bleiben)
  const wunschAendern = (d, z) => {
    setDatum(d);
    setUhrzeit(z);
    setPruefung(null);
    setModus(null);
    setEingabeFehler("");
    setHinweis(null);
  };

  async function pruefen(e) {
    e.preventDefault();
    if (!datum) return setEingabeFehler("Bitte gib ein Datum ein.");
    const dh = datumsHinweis(datum, heute);
    if (dh) return setEingabeFehler(dh);
    if (!uhrzeit) return setEingabeFehler("Bitte wähl eine Uhrzeit.");
    setEingabeFehler("");
    setModus(null);
    setPruefung({ status: "laeuft", datum, uhrzeit });

    let res = null, daten = {};
    try {
      res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aktion: "pruefen", datum, uhrzeit, hp: f.website }),
      });
      daten = await res.json().catch(() => ({}));
    } catch { /* Netzwerkfehler -> unten */ }

    const status = res && res.ok ? daten.status : "fehler";
    setPruefung({
      status: ["frei", "belegt", "unbekannt"].includes(status) ? status : "fehler",
      datum, uhrzeit,
      vorschlaege: Array.isArray(daten.vorschlaege) ? daten.vorschlaege : [],
      text: daten.error || "Die Prüfung hat gerade nicht geklappt. Bitte versuch es gleich noch einmal.",
    });
    if (status === "frei") setModus("buchen");
    else if (status === "unbekannt") setModus("wunsch");
    scrolle(ergebnisRef);
  }

  /* Alternativvorschlag übernehmen: gerade als frei ermittelt, also direkt
     zum Buchen (beim Buchen prüft die API ohnehin noch einmal). */
  function alternativeWaehlen(v) {
    setDatum(v.datum);
    setUhrzeit(v.uhrzeit);
    setEingabeFehler("");
    setHinweis(null);
    setPruefung({ status: "frei", datum: v.datum, uhrzeit: v.uhrzeit, alternative: true });
    setModus("buchen");
    scrolle(ergebnisRef);
  }

  async function senden(e) {
    e.preventDefault();
    const fehlt = [];
    if (!f.unternehmen.trim()) fehlt.push("dein Unternehmen");
    if (!f.name.trim()) fehlt.push("deinen Namen");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) fehlt.push("eine gültige E-Mail");
    if (!f.adresse.trim()) fehlt.push("die Adresse für das Gespräch");
    if (!zustimmung) fehlt.push("deine Zustimmung zum Datenschutz");
    if (fehlt.length) return setHinweis({ text: "Bitte ergänze noch " + fehlt.join(", ") + "." });

    const wunsch = { datum: pruefung.datum, uhrzeit: pruefung.uhrzeit };
    setPhase("senden");
    setHinweis(null);
    let res = null, daten = {};
    try {
      res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, ...wunsch, firmaId, anfrage: modus === "anfrage", hp: f.website, t: Date.now() - start.current }),
      });
      daten = await res.json().catch(() => ({}));
    } catch { /* Netzwerkfehler -> unten */ }

    if (res && res.ok && daten.ok) {
      setBestaetigt(wunsch);
      setPhase(daten.status === "gebucht" ? "gebucht" : "angefragt");
      scrolle(box);
      return;
    }
    setPhase("eingabe");
    if (daten.status === "belegt") {
      // Zwischen Prüfen und Buchen hat jemand anderes die Zeit bekommen
      setPruefung({ ...wunsch, status: "belegt", inzwischen: true, vorschlaege: Array.isArray(daten.vorschlaege) ? daten.vorschlaege : [] });
      setModus(null);
      scrolle(ergebnisRef);
      return;
    }
    setHinweis({ text: daten.error || "Das hat gerade nicht geklappt. Bitte versuch es gleich noch einmal.", kontakt: true });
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

  const laeuft = pruefung?.status === "laeuft";
  const sendet = phase === "senden";
  const geprueft = pruefung && pruefung.status !== "laeuft" ? pruefung : null;
  const wunschText = geprueft ? `${datumLang(geprueft.datum)}, ${geprueft.uhrzeit}–${endeVon(geprueft.uhrzeit)} Uhr` : "";
  const datumInfo = datum && heute && !datumsHinweis(datum, heute) ? datumLang(datum) : null;

  return (
    <div className="jg-cal" ref={box}>
      <Leiste />
      <div className="jg-wunsch">

        {/* 1 · Wunschtermin eintragen und prüfen */}
        <form className="jg-pruefen" noValidate onSubmit={pruefen}>
          <label className="jg-pruefen-h" htmlFor="jg-datum">Dein Wunschtermin</label>
          <p className="jg-pruefen-p">Trag Tag und Uhrzeit ein und prüf, ob der Termin frei ist. Das Gespräch dauert {JG.dauerMin} Minuten, montags bis freitags zwischen {Number(JG.ersterBeginn.slice(0, 2))} und {Number(JG.letztesEnde.slice(0, 2))} Uhr.</p>
          <div className="jg-pruefen-zeile">
            <div className={"jg-termin" + (eingabeFehler ? " is-fehler" : "")}>
              <span className="jg-termin-ic"><Icon d={IcKalender} size={18} /></span>
              <input
                id="jg-datum"
                type="date"
                value={datum}
                min={heute ? fruehesterTag(heute) : undefined}
                max={heute ? spaetesterTag(heute) : undefined}
                onChange={(e) => wunschAendern(e.target.value, uhrzeit)}
                aria-label="Datum"
                aria-describedby="jg-termin-info"
                aria-invalid={!!eingabeFehler}
              />
              <span className="jg-termin-trenner" aria-hidden="true" />
              <select value={uhrzeit} onChange={(e) => wunschAendern(datum, e.target.value)} aria-label="Uhrzeit">
                <option value="">Uhrzeit</option>
                {uhrzeiten().map((z) => <option key={z} value={z}>{z}–{endeVon(z)} Uhr</option>)}
              </select>
            </div>
            <button className="bb-btn bb-btn--ink jg-pruefen-btn" type="submit" disabled={!heute || laeuft}>
              {laeuft ? <><span className="jg-spinner jg-spinner--klein" /> Prüfe …</> : "Prüfen"}
            </button>
          </div>
          <p id="jg-termin-info" className={"jg-termin-info" + (eingabeFehler ? " is-fehler" : "")} role={eingabeFehler ? "alert" : undefined}>
            {eingabeFehler || datumInfo || " "}
          </p>
          {/* Honeypot (Spamschutz): für Menschen unsichtbar, Bots füllen es aus */}
          <div style={{ position: "absolute", left: "-9999px", top: "-9999px", height: 0, overflow: "hidden" }} aria-hidden="true">
            <label htmlFor="jg-website">Website</label><input {...feld("website")} type="text" tabIndex={-1} autoComplete="off" />
          </div>
        </form>

        {/* Ergebnis der Prüfung */}
        <div ref={ergebnisRef} className="jg-ergebnis-platz" aria-live="polite">
          {geprueft?.status === "frei" && (
            <div className="jg-ergebnis jg-ergebnis--frei">
              <span className="jg-ergebnis-ic"><Icon d={IcHaken} /></span>
              <div><b>{geprueft.alternative ? "Gute Wahl, dieser Termin ist frei!" : "Dein Wunschtermin ist frei!"}</b><span>{wunschText}. Trag unten deine Daten ein und buch ihn verbindlich.</span></div>
            </div>
          )}
          {geprueft?.status === "belegt" && (
            <div className="jg-ergebnis jg-ergebnis--belegt">
              <span className="jg-ergebnis-ic"><Icon d={IcX} /></span>
              <div>
                <b>{geprueft.inzwischen ? "Dieser Termin wurde gerade vergeben." : "Dieser Termin ist leider nicht frei."}</b>
                {geprueft.vorschlaege?.length ? (
                  <>
                    <span>{wunschText}. Diese Termine sind noch frei:</span>
                    <div className="jg-alternativen" role="group" aria-label="Freie Alternativen">
                      {geprueft.vorschlaege.map((v) => (
                        <button key={v.datum + v.uhrzeit} type="button" className="jg-alternative" onClick={() => alternativeWaehlen(v)}>
                          <span className="jg-alternative-tag">{v.datum === geprueft.datum ? "Gleicher Tag" : datumKurz(v.datum)}</span>
                          <span className="jg-alternative-zeit">{v.uhrzeit}–{endeVon(v.uhrzeit)} Uhr</span>
                        </button>
                      ))}
                    </div>
                    <span className="jg-alternativen-fuss">Passt nichts davon? Probier einen anderen Tag oder eine andere Uhrzeit.</span>
                  </>
                ) : (
                  <span>{wunschText}. Probier eine andere Uhrzeit oder einen anderen Tag.</span>
                )}
                {modus !== "anfrage" && (
                  <button type="button" className="jg-ergebnis-link" onClick={() => { setModus("anfrage"); scrolle(datenRef); }}>
                    Oder lass dir von uns einen Termin vorschlagen
                  </button>
                )}
              </div>
            </div>
          )}
          {geprueft?.status === "unbekannt" && (
            <div className="jg-ergebnis jg-ergebnis--info">
              <span className="jg-ergebnis-ic"><Icon d={IcInfo} /></span>
              <div><b>Wir können den Termin gerade nicht automatisch prüfen.</b><span>Schick uns deinen Wunsch ({wunschText}), wir bestätigen ihn dir per E-Mail.</span></div>
            </div>
          )}
          {geprueft?.status === "fehler" && <p className="tb-err" role="alert">{geprueft.text}</p>}
        </div>

        {/* 2 · Daten eintragen und buchen (erst nach der Prüfung) */}
        {modus && (
          <form className="jg-daten" ref={datenRef} noValidate onSubmit={senden}>
            <h3 className="jg-pruefen-h">{modus === "anfrage" ? "Terminvorschlag anfordern" : "Deine Daten"}</h3>
            <div className="jg-felder">
              <FirmenAuswahl
                id="jg-unternehmen"
                className="jg-feld combo-field"
                label="Unternehmen"
                placeholder="Name deines Unternehmens"
                wert={f.unternehmen}
                partnerId={firmaId}
                nestplayRef={null}
                vorschlaege={firmen}
                onText={firmaTippen}
                onWahl={firmaWaehlen}
                freitextHinweis="wird so übernommen"
                required
              />
              <div className="jg-feld"><label htmlFor="jg-name">Ansprechperson</label><input {...feld("name")} type="text" autoComplete="name" placeholder="Vor- und Nachname" required /></div>
              <div className="jg-feld"><label htmlFor="jg-email">E-Mail</label><input {...feld("email")} type="email" autoComplete="email" placeholder="name@unternehmen.de" required /></div>
              <div className="jg-feld"><label htmlFor="jg-telefon">Telefon <small>optional</small></label><input {...feld("telefon")} type="tel" autoComplete="tel" placeholder="Für kurzfristige Rückfragen" /></div>
              <div className="jg-feld jg-feld--breit">
                <label htmlFor="jg-adresse">Wo findet das Gespräch statt?</label>
                <input {...feld("adresse")} type="text" autoComplete="street-address" placeholder="Straße, PLZ und Ort" required aria-describedby={autoAdresse && f.adresse === autoAdresse ? "jg-adresse-info" : undefined} />
                {autoAdresse && f.adresse === autoAdresse ? (
                  <span id="jg-adresse-info" className="jg-feld-info">Eure Firmenanschrift aus unseren Partnerdaten. Findet das Gespräch woanders statt, ändere sie einfach.</span>
                ) : null}
              </div>
              <div className="jg-feld jg-feld--breit"><label htmlFor="jg-nachricht">Was sollen wir vorab wissen? <small>optional</small></label><textarea {...feld("nachricht")} placeholder="z. B. wie viele Azubis ihr 2027 sucht oder welche Themen euch wichtig sind" /></div>
            </div>
            <label className="bb-check jg-check">
              <input type="checkbox" checked={zustimmung} onChange={(e) => setZustimmung(e.target.checked)} />
              <span>Ich stimme der Verarbeitung meiner Daten zur Terminabstimmung gemäß <a href="/datenschutz" target="_blank" rel="noopener">Datenschutzerklärung</a> zu.</span>
            </label>

            <div className="jg-absenden">
              <div className="jg-absenden-info">
                <span className="jg-absenden-label"><Icon d={IcKalender} size={15} /> {modus === "buchen" ? "Dein Termin" : "Dein Wunschtermin"}</span>
                <span className="jg-absenden-wert">{wunschText}</span>
              </div>
              <button className="bb-btn bb-btn--gold" type="submit" disabled={sendet}>
                {sendet
                  ? <><span className="jg-spinner jg-spinner--klein" /> Wird gesendet …</>
                  : modus === "buchen" ? "Termin verbindlich buchen" : modus === "anfrage" ? "Terminvorschlag anfordern" : "Wunschtermin senden"}
              </button>
              {hinweis && (
                <p className="tb-err" role="alert">
                  {hinweis.text}
                  {hinweis.kontakt && <> Du erreichst uns auch unter <a href="mailto:info@nest-bildungsbar.de">info@nest-bildungsbar.de</a>.</>}
                </p>
              )}
            </div>
            {modus === "buchen" && <p className="jg-fein">Nach dem Buchen bekommst du direkt eine Kalendereinladung per E-Mail.</p>}
          </form>
        )}
      </div>
    </div>
  );
}

function Leiste() {
  return (
    <div className="jg-cal-bar">
      <span className="jg-cal-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <span className="jg-cal-title"><Icon d={IcKalender} size={16} /> Wunschtermin prüfen</span>
    </div>
  );
}
