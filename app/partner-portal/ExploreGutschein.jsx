"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

/* Jahresgutscheine für NEST Explore im Partner-Login.

   Je nach Kooperation bekommt ein Partnerunternehmen pro Jahr 1 bis 3 Codes
   für kostenfreie Plätze bei NEST-Explore-Veranstaltungen (klein 1, mittel 2,
   groß 3; die Stufe kommt aus dem Vertriebscockpit). Die Codes gehören dem
   Unternehmen: Alle Logins derselben Firma sehen dieselben Codes. Sie werden
   beim ersten Abruf in der Datenbank ausgestellt (mein_explore_gutschein,
   siehe supabase/partner-kooperation.sql) und im Buchungsformular auf
   nest-explore.de eingelöst.

   Regeln (werden beim Einlösen in der Datenbank geprüft):
   - gilt nur für Termine im Gutscheinjahr und ist bis 31.12. einlösbar,
   - nicht übertragbar: nur mit einer Adresse des Unternehmens (Firmen-
     Domain bzw. genau die Login-Adresse bei Freemail),
   - jeder Code einmal einlösbar.

   Dauergutscheine (z. B. für das NEST-Team) hängen an der E-Mail-Domain des
   Logins: ohne Ablaufdatum, beliebig oft einlösbar, aber nur mit einer
   Adresse dieser Domain. Sie erscheinen bei jedem Login der Domain, auch
   beim Admin. */

const TERMINKALENDER = "https://nest-explore.de/terminkalender";

export const STUFE_TEXT = {
  gross: "Große Kooperation",
  mittel: "Mittlere Kooperation",
  klein: "Kleine Kooperation",
  sonder: "Kooperation",
};

function datumLang(iso) {
  if (!iso) return "";
  const d = new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso);
  if (isNaN(d)) return "";
  return d.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
}

function wortZahl(n) {
  return ["kein", "ein", "zwei", "drei"][n] || String(n);
}

// Dauergutschein: ein Code für beliebig viele Explore-Termine, ohne Ablauf
function DauerGutschein({ g, kopiert, onKopieren }) {
  const kostenfrei = g.rabatt >= 100;
  return (
    <div className="ex-gs ex-gs--mehr">
      <div className="ex-gs-links">
        <div className="ex-gs-kopf">
          <span className="ex-gs-label">Dauergutschein NEST Explore</span>
          {g.gesperrt
            ? <span className="ex-gs-status">gesperrt</span>
            : <span className="ex-gs-status ex-gs-status--ok">unbegrenzt gültig</span>}
        </div>
        <h4 className="ex-gs-titel">{kostenfrei ? "Explore-Termine kostenfrei buchen" : g.rabatt + " % Rabatt auf Explore-Termine"}</h4>
        <p className="ex-gs-text">
          Dieser Code hat kein Ablaufdatum und lässt sich beliebig oft einlösen, für jeden Termin im
          Terminkalender. Gebt ihn im Buchungsformular ein,{" "}
          {kostenfrei ? "dann kostet der Platz 0 € und es kommt keine Rechnung." : "dann gibt es " + g.rabatt + " % Rabatt auf die Rechnung."}
        </p>
        <ul className="ex-gs-regeln">
          <li>Gilt nur für Buchungen mit einer E-Mail-Adresse <b>@{g.domain}</b>.</li>
          <li>{g.genutzt ? <>Bisher <b>{g.genutzt}</b> {g.genutzt === 1 ? "Buchung" : "Buchungen"} mit diesem Code.</> : "Bisher noch keine Buchung mit diesem Code."}</li>
        </ul>
      </div>
      <div className="ex-gs-codes">
        <div className={"ex-gs-platz" + (g.code ? "" : " is-gesperrt")}>
          <span className="ex-gs-code-label">Euer Code</span>
          {g.code ? (
            <>
              <code className="ex-gs-code">{g.code}</code>
              <span className="ex-gs-platz-aktionen">
                <button type="button" className="btn btn-outline ex-gs-kopieren" onClick={() => onKopieren(g.code)}>
                  {kopiert === g.code ? "Kopiert ✓" : "Kopieren"}
                </button>
                <a className="btn btn-primary" href={TERMINKALENDER + "?gutschein=" + encodeURIComponent(g.code)} target="_blank" rel="noopener">
                  Termin buchen ↗
                </a>
              </span>
            </>
          ) : (
            <span className="ex-gs-platz-info">Aktuell gesperrt. Fragen dazu an info@nest-bildungsbar.de.</span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ExploreGutschein() {
  const [daten, setDaten] = useState(null);
  const [kopiert, setKopiert] = useState("");

  useEffect(() => {
    let aktiv = true;
    supabase.rpc("mein_explore_gutschein").then(({ data, error }) => {
      if (!aktiv) return;
      if (error) { console.warn("Explore-Gutscheine konnten nicht geladen werden:", error.message); return; }
      setDaten(data || null);
    });
    return () => { aktiv = false; };
  }, []);

  async function kopieren(code) {
    try {
      await navigator.clipboard.writeText(code);
      setKopiert(code);
      setTimeout(() => setKopiert(""), 1800);
    } catch {
      window.prompt("Code zum Kopieren:", code);
    }
  }

  if (!daten) return null;

  // Dauergutscheine der eigenen E-Mail-Domain (z. B. NEST-Team, auch Admin)
  const dauer = (daten.dauergutscheine || []).map((g, i) => (
    <DauerGutschein key={"d" + i} g={g} kopiert={kopiert} onKopieren={kopieren} />
  ));
  if (daten.admin || (daten.zuordnung === "keine" && dauer.length)) {
    return dauer.length ? <div className="ex-gs-liste">{dauer}</div> : null;
  }

  // Noch keinem Partner zugeordnet bzw. Zuordnung in Prüfung
  if (daten.zuordnung === "pruefen") {
    return (
      <div className="ex-gs-liste">
        {dauer}
        <div className="ex-gs ex-gs--aus">
          <div className="ex-gs-kopf"><span className="ex-gs-label">Explore-Gutscheine</span><span className="ex-gs-status">in Prüfung</span></div>
          <p className="ex-gs-text">
            Wir prüfen gerade, ob euer Zugang zu <b>{daten.partner}</b> gehört. Danach erscheinen hier die
            kostenfreien Plätze aus eurer Kooperation. Fragen dazu? Schreibt uns an{" "}
            <a href="mailto:info@nest-bildungsbar.de">info@nest-bildungsbar.de</a>.
          </p>
        </div>
      </div>
    );
  }
  if (daten.zuordnung === "keine") {
    return (
      <div className="ex-gs-liste">
        <div className="ex-gs ex-gs--aus">
          <div className="ex-gs-kopf"><span className="ex-gs-label">Explore-Gutscheine für NEST-Partner</span></div>
          <p className="ex-gs-text">
            Je nach Kooperation sind für NEST-Partner 1 bis 3 Plätze bei NEST Explore pro Jahr kostenfrei.
            Euer Zugang ist noch keinem Partnerunternehmen zugeordnet. Ihr seid Partner? Wählt euer Unternehmen
            unter <a href="#abschnitt-konto">Konto &amp; Zugang</a> aus der Liste oder schreibt uns an{" "}
            <a href="mailto:info@nest-bildungsbar.de">info@nest-bildungsbar.de</a>.
          </p>
        </div>
      </div>
    );
  }

  const liste = daten.gutscheine || [];
  if (!liste.length) return dauer.length ? <div className="ex-gs-liste">{dauer}</div> : null;

  const domains = (daten.domains && daten.domains.length ? daten.domains : daten.firmen_domain ? [daten.firmen_domain] : []);
  const jahre = [...new Set(liste.map((g) => g.jahr))].sort();
  const stufe = STUFE_TEXT[daten.stufe] || "Kooperation";

  return (
    <div className="ex-gs-liste">
      {dauer}
      {jahre.map((jahr) => {
        const codes = liste.filter((g) => g.jahr === jahr).sort((a, b) => a.nummer - b.nummer);
        const offen = codes.filter((g) => !g.eingeloest_am && !g.gesperrt && g.code);
        const anzahl = Math.max(daten.kontingent || 0, codes.length);
        const alleEingeloest = codes.every((g) => g.eingeloest_am);
        return (
          <div key={jahr} className={"ex-gs ex-gs--mehr" + (alleEingeloest ? " ex-gs--eingeloest" : "")}>
            <div className="ex-gs-links">
              <div className="ex-gs-kopf">
                <span className="ex-gs-label">Eure Explore-Gutscheine {jahr}</span>
                {alleEingeloest
                  ? <span className="ex-gs-status ex-gs-status--ok">✓ alle eingelöst</span>
                  : <span className="ex-gs-status">{offen.length} von {anzahl} offen</span>}
              </div>
              <h4 className="ex-gs-titel">
                {anzahl === 1 ? "1 Termin" : anzahl + " Termine"} NEST Explore inklusive
              </h4>
              <p className="ex-gs-text">
                <b>{stufe}{daten.partner ? " · " + daten.partner : ""}</b>: {wortZahl(anzahl)} kostenfreie{anzahl === 1 ? "r Platz" : " Plätze"} bei
                Explore-Terminen in {jahr}, ein Code pro Platz. Gebt den Code im Buchungsformular ein, dann kostet
                der Platz 0 € und es kommt keine Rechnung.
              </p>
              <ul className="ex-gs-regeln">
                <li>Gilt für Termine im Jahr {jahr}, einlösbar bis {datumLang(make31(jahr))}. Jeder Code einmal.</li>
                <li>
                  Nicht übertragbar: Bucht mit {domains.length
                    ? <>einer E-Mail-Adresse {domains.map((d, i) => <span key={d}>{i ? " oder " : ""}<b>@{d}</b></span>)}</>
                    : <>genau eurer Login-Adresse <b>{daten.email}</b></>}.
                </li>
              </ul>
            </div>

            <div className="ex-gs-codes">
              {codes.map((g) => {
                const eingeloest = !!g.eingeloest_am;
                return (
                  <div key={g.nummer} className={"ex-gs-platz" + (eingeloest ? " is-eingeloest" : g.code ? "" : " is-gesperrt")}>
                    <span className="ex-gs-code-label">Platz {g.nummer}</span>
                    {g.code ? (
                      <code className={"ex-gs-code" + (eingeloest ? " ex-gs-code--alt" : "")}>{g.code}</code>
                    ) : (
                      <span className="ex-gs-platz-info">Aktuell nicht freigegeben</span>
                    )}
                    {eingeloest ? (
                      <span className="ex-gs-platz-info">
                        ✓ Eingelöst am {datumLang(g.eingeloest_am)}
                        {g.termin_text || g.schule ? <> · {[g.termin_text, g.schule].filter(Boolean).join(" · ")}</> : null}
                      </span>
                    ) : g.code ? (
                      <span className="ex-gs-platz-aktionen">
                        <button type="button" className="btn btn-outline ex-gs-kopieren" onClick={() => kopieren(g.code)}>
                          {kopiert === g.code ? "Kopiert ✓" : "Kopieren"}
                        </button>
                        <a className="btn btn-primary" href={TERMINKALENDER + "?gutschein=" + encodeURIComponent(g.code)} target="_blank" rel="noopener">
                          Termin buchen ↗
                        </a>
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function make31(jahr) {
  return jahr + "-12-31";
}
