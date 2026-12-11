"use client";

import {
  ANGEBOTE,
  BUDGET,
  DAUER,
  INTERESSE,
  JA_NEIN,
  JAHR,
  MONATE,
  OFFENE_ANGEBOTE,
  SCHRITTE,
  TAGE,
  TAGESZEIT,
  TEAM,
  THEMEN,
  bedarf,
  euro,
  fortschritt,
  offenerPreis,
  themenWerte,
} from "@/lib/ausbildungscheck";
import { Chips, Ic, MonatsWahl, Notiz, Skala, TextFeld, ZahlFeld } from "./Bausteine";
import { geheZu } from "./hilfe";
import PartnerStand from "./PartnerStand";

/* Das Interview: ein Schritt pro Seite, große Tippflächen, alles sofort gespeichert. */

/* Wert an einem Pfad setzen; leere Werte werden entfernt */
export function setzePfad(obj, pfad, wert) {
  let o = obj;
  for (const k of pfad.slice(0, -1)) {
    if (!o[k] || typeof o[k] !== "object") o[k] = {};
    o = o[k];
  }
  const letzter = pfad[pfad.length - 1];
  const leer = wert === null || wert === undefined || wert === "" || (Array.isArray(wert) && !wert.length);
  if (leer) delete o[letzter];
  else o[letzter] = wert;
}

const komma = (n) => n.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function Interview({ check, firma, schritt, aendern, speicher, merkePerson, einstellungen }) {
  const a = check.antworten;
  const s = SCHRITTE[schritt - 1];
  const fs = fortschritt(a);
  const setze = (pfad, wert) => aendern((x) => setzePfad(x, pfad, wert));
  const geh = (n) => geheZu(`gespraech/${check.id}/${n}`);
  const zumErgebnis = () => geheZu(`ergebnis/${check.id}`);

  return (
    <main className="vc ac ac-interview">
      <div className="ac-ileiste">
        <div className="ac-wrap ac-ileiste-innen">
          <button type="button" className="ac-ileiste-zurueck" onClick={() => geheZu("")}>
            {Ic.zurueck}
            <span>Übersicht</span>
          </button>
          <div className="ac-ileiste-titel">
            <span className="vc-eyebrow">Ausbildungscheck {JAHR}</span>
            <b>{firma.name}</b>
          </div>
          <span className={`vc-status vc-status--${speicher.art === "fehler" ? "fehler" : speicher.art === "ok" ? "ok" : "neutral"}`} role="status" aria-live="polite">
            {speicher.text || "Speichert automatisch"}
          </span>
          <button type="button" className="vc-btn vc-btn--gold vc-btn--sm" onClick={zumErgebnis}>
            Ergebnis
          </button>
        </div>
        <nav className="ac-wrap ac-schritte" aria-label="Schritte des Gesprächs">
          {SCHRITTE.map((x, i) => {
            const aktiv = i + 1 === schritt;
            return (
              <button
                key={x.id}
                type="button"
                className={`ac-schritt-pill${aktiv ? " is-aktiv" : ""}${fs.erledigt[i] ? " is-fertig" : ""}`}
                aria-current={aktiv ? "step" : undefined}
                onClick={() => geh(i + 1)}
              >
                <span className="ac-schritt-pill-nr">{fs.erledigt[i] && !aktiv ? Ic.haken : i + 1}</span>
                <span className="ac-schritt-pill-text">{x.titel}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="ac-wrap ac-schritt">
        <header className="ac-schritt-kopf">
          <span className="ac-schritt-nr">
            Schritt {schritt} von {SCHRITTE.length}
            <span className="ac-dauer">{Ic.uhr}ca. {s.minuten} Min</span>
          </span>
          <h2>{s.titel}</h2>
          <p className="ac-einstieg">
            <span>Einstiegsfrage</span>„{s.einstieg}“
          </p>
        </header>

        {schritt === 1 ? <Gespraech a={a} setze={setze} merkePerson={merkePerson} /> : null}

        {s.zahlen?.length ? (
          <section className="ac-karte">
            <h3 className="ac-karte-titel">Zahlen</h3>
            <div className="ac-zahlen">
              {s.zahlen.map((z) => (
                <ZahlFeld key={z.id} id={`z-${z.id}`} label={z.label} wert={a.zahlen?.[z.id]} onWert={(v) => setze(["zahlen", z.id], v)} />
              ))}
            </div>
            {s.exploreFrage ? (
              <div className="ac-unterfrage">
                <span className="ac-unterfrage-text">Ist euer inklusiver NEST-Explore-Termin {JAHR} schon gebucht?</span>
                <Chips optionen={JA_NEIN} wert={a.flags?.exploreGebucht} onWahl={(v) => setze(["flags", "exploreGebucht"], v)} label="Explore-Termin gebucht" />
              </div>
            ) : null}
            {s.startMonat ? (
              <div className="ac-unterfrage">
                <span className="ac-unterfrage-text">Wann starten die neuen Azubis?</span>
                <Chips
                  optionen={[7, 8, 9]}
                  wert={a.flags?.startMonat}
                  onWahl={(v) => setze(["flags", "startMonat"], v)}
                  label="Ausbildungsstart"
                  anzeige={(m) => `${MONATE[m - 1]} ${JAHR}`}
                />
              </div>
            ) : null}
          </section>
        ) : null}

        {s.partnerStand ? <PartnerStand firma={firma} a={a} setze={setze} abgeschlossen={check.status === "abgeschlossen"} /> : null}

        {s.fragen.map((f) => (
          <section key={f.id} className="ac-karte ac-frage">
            <div className="ac-frage-text">
              <span className="ac-frage-thema">{f.themen.map((t) => THEMEN[t].kurz).join(" · ")}</span>
              <h3>{f.text}</h3>
            </div>
            <Skala
              wert={a.werte?.[f.id] ?? null}
              onWahl={(v) => setze(["werte", f.id], v)}
              links={`1 · ${f.links}`}
              rechts={`${f.rechts} · 5`}
              label={f.text}
            />
            <Notiz wert={a.notizen?.[f.id]} onWert={(v) => setze(["notizen", f.id], v)} platzhalter="Notiz zu dieser Frage …" />
          </section>
        ))}

        {s.rahmen ? <Rahmen a={a} setze={setze} /> : null}
        {s.offen ? <OffeneTermine a={a} setze={setze} einstellungen={einstellungen} /> : null}
        {s.top3 ? <Top3 a={a} setze={setze} /> : null}

        <section className="ac-karte ac-schritt-notiz">
          <h3 className="ac-karte-titel">Notizen zu „{s.titel}“</h3>
          <Notiz wert={a.notizen?.[s.id]} onWert={(v) => setze(["notizen", s.id], v)} platzhalter="Was sonst noch wichtig war …" />
        </section>
      </div>

      <footer className="ac-ifuss">
        <div className="ac-wrap ac-ifuss-innen">
          <button type="button" className="vc-btn vc-btn--rand" onClick={() => geh(schritt - 1)} disabled={schritt === 1}>
            {Ic.zurueck}
            Zurück
          </button>
          <span className="ac-ifuss-stand">
            {fs.anzahl} von {fs.gesamt} Schritten ausgefüllt
          </span>
          {schritt < SCHRITTE.length ? (
            <button type="button" className="vc-btn vc-btn--ink" onClick={() => geh(schritt + 1)}>
              <span className="ac-nur-breit">Weiter:&nbsp;</span>
              {SCHRITTE[schritt].titel}
              {Ic.weiter}
            </button>
          ) : (
            <button type="button" className="vc-btn vc-btn--gold" onClick={zumErgebnis}>
              Ergebnis zeigen
              {Ic.weiter}
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}

function Gespraech({ a, setze, merkePerson }) {
  return (
    <section className="ac-karte">
      <h3 className="ac-karte-titel">Gespräch</h3>
      <div className="ac-raster">
        <TextFeld id="g-name" label="Gesprächspartner:in" wert={a.meta?.name} onWert={(v) => setze(["meta", "name"], v)} platzhalter="Name" />
        <TextFeld id="g-rolle" label="Rolle" wert={a.meta?.rolle} onWert={(v) => setze(["meta", "rolle"], v)} platzhalter="z. B. Ausbildungsleitung" />
        <div className="ac-feld">
          <label htmlFor="g-datum">Datum</label>
          <input id="g-datum" type="date" value={a.meta?.datum || ""} onChange={(e) => setze(["meta", "datum"], e.target.value)} />
        </div>
        <div className="ac-feld">
          <span className="ac-feld-label">Geführt von</span>
          <Chips
            optionen={TEAM}
            wert={a.meta?.gefuehrtVon}
            onWahl={(v) => {
              setze(["meta", "gefuehrtVon"], v);
              merkePerson(v);
            }}
            label="Geführt von"
          />
        </div>
      </div>
      <p className="ac-tipp">
        Kurz erklären: Das ist ein Service. Ihr bekommt am Ende ein Ausbildungsprofil und höchstens drei Empfehlungen, die ihr intern weitergeben könnt.
      </p>
    </section>
  );
}

function Rahmen({ a, setze }) {
  const r = a.rahmen || {};
  return (
    <>
      <section className="ac-karte">
        <h3 className="ac-karte-titel">Wer entscheidet?</h3>
        <div className="ac-raster">
          <TextFeld id="r-entscheider" label="Entscheidet über Workshops und Budget" wert={r.entscheider} onWert={(v) => setze(["rahmen", "entscheider"], v)} platzhalter="Name, Funktion" />
          <div className="ac-feld">
            <span className="ac-feld-label">Ist diese Person heute dabei?</span>
            <Chips optionen={JA_NEIN} wert={r.entscheiderDabei} onWahl={(v) => setze(["rahmen", "entscheiderDabei"], v)} label="Entscheider dabei" />
          </div>
        </div>
      </section>
      <section className="ac-karte">
        <h3 className="ac-karte-titel">Budget {JAHR}</h3>
        <Chips optionen={BUDGET} wert={r.budget} onWahl={(v) => setze(["rahmen", "budget"], v)} label="Budget" />
        <TextFeld id="r-budgetzeit" label="Wann wird das Budget festgelegt?" wert={r.budgetZeitpunkt} onWert={(v) => setze(["rahmen", "budgetZeitpunkt"], v)} platzhalter="z. B. im Januar mit der Geschäftsführung" />
      </section>
      <section className="ac-karte">
        <h3 className="ac-karte-titel">Zeitfenster für Workshops im Betrieb</h3>
        <span className="ac-feld-label">Welche Monate passen?</span>
        <MonatsWahl wert={r.monate} onWahl={(v) => setze(["rahmen", "monate"], v)} label="Monate für Workshops im Betrieb" />
        <span className="ac-feld-label">Welche Tage?</span>
        <Chips optionen={TAGE} wert={r.tage || []} mehrfach onWahl={(v) => setze(["rahmen", "tage"], v)} label="Wochentage" />
        <span className="ac-feld-label">Wie lang darf ein Workshop sein?</span>
        <Chips optionen={DAUER} wert={r.dauer} onWahl={(v) => setze(["rahmen", "dauer"], v)} label="Dauer" />
      </section>
    </>
  );
}

function OffeneTermine({ a, setze, einstellungen }) {
  const o = a.offen || {};
  const staffel = einstellungen?.offenStaffel || [100, 75, 50];
  const zeilen = OFFENE_ANGEBOTE.map((id) => ({ id, n: o.anzahl?.[id] || 0 }));
  const summe = zeilen.reduce((s, z) => s + offenerPreis(z.n, staffel), 0);
  const azubis = zeilen.reduce((s, z) => s + z.n, 0);

  return (
    <>
      <section className="ac-karte ac-offen-intro">
        <div>
          <h3 className="ac-karte-titel">Offene Termine für einzelne Azubis</h3>
          <p>
            Eure Azubis lernen gemeinsam mit Azubis anderer NEST-Partner. Ideal, wenn ihr nur ein oder zwei Azubis schicken möchtet oder es für einen eigenen Workshop
            zu wenige sind.
          </p>
        </div>
        <ol className="ac-staffel" aria-label="Preise je offenem Termin">
          <li><b>{euro(staffel[0])}</b><span>1. Azubi</span></li>
          <li><b>{euro(staffel[1])}</b><span>2. Azubi</span></li>
          <li><b>{euro(staffel[2])}</b><span>ab dem 3. Azubi</span></li>
        </ol>
      </section>

      <section className="ac-karte">
        <h3 className="ac-karte-titel">Interesse an offenen Terminen?</h3>
        <Chips optionen={INTERESSE} wert={o.interesse} onWahl={(v) => setze(["offen", "interesse"], v)} label="Interesse an offenen Terminen" />
      </section>

      {o.interesse && o.interesse !== "nein" ? (
        <>
          <section className="ac-karte">
            <h3 className="ac-karte-titel">Welche Themen, wie viele Azubis?</h3>
            <ul className="ac-offen-liste">
              {zeilen.map(({ id, n }) => (
                <li key={id} className={n ? "is-an" : ""}>
                  <span className="ac-offen-text">
                    <b>{ANGEBOTE[id].titel}</b>
                    <small>{ANGEBOTE[id].text}</small>
                  </span>
                  <ZahlFeld klein id={`o-${id}`} label="" wert={n || null} max={99} onWert={(v) => setze(["offen", "anzahl", id], v || null)} />
                  <span className="ac-offen-preis">{n ? euro(offenerPreis(n, staffel)) : "–"}</span>
                </li>
              ))}
            </ul>
            <div className="ac-offen-summe">
              <span>
                {azubis} {azubis === 1 ? "Teilnahme" : "Teilnahmen"}
              </span>
              <b>{euro(summe)}</b>
            </div>
          </section>
          <section className="ac-karte">
            <h3 className="ac-karte-titel">Wann passt es?</h3>
            <span className="ac-feld-label">Zeitraum</span>
            <MonatsWahl wert={o.monate} onWahl={(v) => setze(["offen", "monate"], v)} label="Monate für offene Termine" />
            <span className="ac-feld-label">Wochentage</span>
            <Chips optionen={TAGE} wert={o.tage || []} mehrfach onWahl={(v) => setze(["offen", "tage"], v)} label="Wochentage" />
            <span className="ac-feld-label">Tageszeit</span>
            <Chips optionen={TAGESZEIT} wert={o.tageszeit} onWahl={(v) => setze(["offen", "tageszeit"], v)} label="Tageszeit" />
          </section>
        </>
      ) : null}
    </>
  );
}

function Top3({ a, setze }) {
  const top3 = a.top3 || [];
  const werte = themenWerte(a);
  const b = bedarf(a);
  const eindruck = Object.keys(THEMEN)
    .filter((id) => (b[id] ?? 0) >= 0.5)
    .sort((x, y) => (b[y] ?? 0) - (b[x] ?? 0))
    .slice(0, 3);

  const tippen = (id) => {
    if (top3.includes(id)) setze(["top3"], top3.filter((x) => x !== id));
    else if (top3.length < 3) setze(["top3"], [...top3, id]);
  };

  return (
    <>
      <section className="ac-karte">
        <h3 className="ac-karte-titel">Der Partner entscheidet</h3>
        <p className="ac-tipp ac-tipp--oben">
          Tablet rüberreichen oder gemeinsam auswählen: zuerst das wichtigste Thema. Nochmal tippen nimmt ein Thema wieder heraus.
        </p>
        <ol className="ac-top3-plaetze">
          {[0, 1, 2].map((i) => (
            <li key={i} className={top3[i] ? "is-belegt" : ""}>
              <span className="ac-top3-nr">{i + 1}</span>
              {top3[i] ? (
                <>
                  <b>{THEMEN[top3[i]].titel}</b>
                  <button type="button" className="ac-top3-weg" aria-label={`${THEMEN[top3[i]].titel} entfernen`} onClick={() => tippen(top3[i])}>
                    {Ic.zu}
                  </button>
                </>
              ) : (
                <span className="ac-top3-leer">Thema wählen</span>
              )}
            </li>
          ))}
        </ol>
      </section>

      <div className="ac-themen">
        {Object.entries(THEMEN).map(([id, t]) => {
          const platz = top3.indexOf(id);
          const w = werte[id];
          return (
            <button
              key={id}
              type="button"
              className={`ac-thema${platz >= 0 ? " is-an" : ""}`}
              aria-pressed={platz >= 0}
              disabled={platz < 0 && top3.length >= 3}
              onClick={() => tippen(id)}
            >
              <span className="ac-thema-kopf">
                <b>{t.titel}</b>
                {platz >= 0 ? <span className="ac-thema-platz">{platz + 1}</span> : null}
              </span>
              <span className="ac-thema-angebot">{ANGEBOTE[t.angebot].titel}</span>
              {w !== null ? (
                <span className="ac-thema-wert" title={`Durchschnitt der Skala: ${komma(w)} von 5`}>
                  <span className="ac-mini-balken" aria-hidden="true">
                    <i style={{ width: `${(w / 5) * 100}%` }} />
                  </span>
                  {komma(w)} / 5
                </span>
              ) : (
                <span className="ac-thema-wert ac-thema-wert--leer">noch nicht bewertet</span>
              )}
            </button>
          );
        })}
      </div>

      {eindruck.length ? (
        <p className="ac-tipp">
          Aus den Antworten fallen auf: <b>{eindruck.map((id) => THEMEN[id].titel).join(", ")}</b>. Die Reihenfolge legt der Partner fest.
        </p>
      ) : null}
    </>
  );
}
