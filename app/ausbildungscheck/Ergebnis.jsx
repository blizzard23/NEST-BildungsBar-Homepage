"use client";

import { useEffect, useMemo, useState } from "react";
import { JAHR, MAX_EMPFEHLUNGEN, THEMEN, empfehlungen, euro, monateText, partnerText, themenWerte, zusammenfassung } from "@/lib/ausbildungscheck";
import { Ic, ZahlFeld } from "./Bausteine";
import { setzePfad } from "./Interview";
import { geheZu } from "./hilfe";

/* Ergebnis: Ausbildungsprofil + höchstens drei Empfehlungen mit Preis.
   Die Seite zeigt ihr direkt dem Partner; „PDF“ druckt genau dieses Blatt.
   Interne Angaben (Budget, Entscheider, Export) stehen nur in der Nachbereitung. */

const komma = (n) => n.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const datumDe = (iso) => (iso ? new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");

const KENNZAHLEN = [
  ["azubis", "Azubis aktuell"],
  ["neue27", `Neue Azubis ${JAHR}`],
  ["plaetze27", `Plätze ab Sommer ${JAHR}`],
  ["abbrueche", "Abbrüche 2026"],
  ["unbesetzt", "Unbesetzte Plätze 2026"],
  ["ausbildende", "Ausbildende"],
];

export default function Ergebnis({ check, firma, einstellungen, integrationen, aendern, speicher, statusSetzen, verwerfen, checkErsetzen, speichernJetzt }) {
  const a = check.antworten;
  const e = einstellungen;
  const emp = useMemo(() => empfehlungen(a, e), [a, e]);
  const werte = themenWerte(a);
  const [panel, setPanel] = useState(false);
  const anpassen = (id, feld, wert) =>
    aendern((x) => {
      setzePfad(x, ["anpassungen", id, feld], wert);
      if (x.anpassungen?.[id] && !Object.keys(x.anpassungen[id]).length) delete x.anpassungen[id];
    });
  const ausgeblendet = Object.entries(a.anpassungen || {}).filter(([, v]) => v.aus).map(([id]) => id);

  function drucken() {
    const alt = document.title;
    document.title = `Ausbildungscheck ${JAHR} – ${firma.name}`;
    window.print();
    setTimeout(() => {
      document.title = alt;
    }, 1500);
  }

  const meta = a.meta || {};
  const unterzeile = [
    datumDe(meta.datum),
    meta.name ? `Gespräch mit ${meta.name}${meta.rolle ? ` (${meta.rolle})` : ""}` : "",
    meta.gefuehrtVon ? `für NEST: ${meta.gefuehrtVon}` : "",
  ].filter(Boolean);
  const bewertet = Object.entries(werte).filter(([, w]) => w !== null);
  const zeitraeume = [...new Set(emp.liste.map((x) => x.zeitraum).filter((z) => z && z !== "nach Absprache"))];

  return (
    <main className="vc ac ac-ergebnis">
      <div className="ac-ileiste ac-nur-bildschirm">
        <div className="ac-wrap ac-ileiste-innen">
          <button type="button" className="ac-ileiste-zurueck" onClick={() => geheZu(`gespraech/${check.id}/8`)}>
            {Ic.zurueck}
            <span>Interview</span>
          </button>
          <div className="ac-ileiste-titel">
            <span className="vc-eyebrow">Ergebnis{check.status === "abgeschlossen" ? " · abgeschlossen" : ""}</span>
            <b>{firma.name}</b>
          </div>
          <span className={`vc-status vc-status--${speicher.art === "fehler" ? "fehler" : speicher.art === "ok" ? "ok" : "neutral"}`} role="status" aria-live="polite">
            {speicher.text || "Speichert automatisch"}
          </span>
          <button type="button" className="vc-btn vc-btn--navy vc-btn--sm" onClick={drucken}>
            {Ic.drucken}
            PDF
          </button>
          <button type="button" className="vc-btn vc-btn--gold vc-btn--sm" onClick={() => setPanel(true)}>
            Nachbereitung
          </button>
        </div>
      </div>

      <div className="ac-wrap">
        <article className="ac-blatt">
          <header className="ac-blatt-kopf">
            <div>
              <span className="ac-blatt-eyebrow">Ausbildungscheck {JAHR} · Euer Ausbildungsprofil</span>
              <h1>{firma.name}</h1>
              {unterzeile.length ? <p>{unterzeile.join(" · ")}</p> : null}
            </div>
            <span className="ac-blatt-logo">
              <img src="/assets/img/Logo/nest-bildungsbar-logo-weiss.png" alt="NEST BildungsBar" />
            </span>
          </header>

          <section className="ac-abschnitt">
            <h2>Eure Ausbildung in Zahlen</h2>
            <div className="ac-kennzahlen">
              {KENNZAHLEN.map(([id, label]) => (
                <div key={id} className="ac-kennzahl">
                  <b>{a.zahlen?.[id] ?? "–"}</b>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </section>

          {bewertet.length ? (
            <section className="ac-abschnitt">
              <div className="ac-abschnitt-kopf">
                <h2>So steht ihr da</h2>
                <span className="ac-legende">Eure Einschätzung · 1 = großer Handlungsbedarf, 5 = läuft sehr gut · Gold = Handlungsfeld (2 oder weniger)</span>
              </div>
              <ul className="ac-profil">
                {bewertet.map(([id, w]) => {
                  const platz = (a.top3 || []).indexOf(id);
                  return (
                    <li key={id} className={w <= 2 ? "is-bedarf" : ""}>
                      <span className="ac-profil-label">
                        {THEMEN[id].titel}
                        {platz >= 0 ? <span className="ac-profil-prio">{Ic.stern}Priorität {platz + 1}</span> : null}
                      </span>
                      <span className="ac-profil-balken" title={`${THEMEN[id].titel}: ${komma(w)} von 5`}>
                        <i style={{ width: `${(w / 5) * 100}%` }} />
                      </span>
                      <span className="ac-profil-wert">
                        {komma(w)}
                        <small> / 5</small>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {(a.top3 || []).length ? (
            <section className="ac-abschnitt">
              <h2>Eure Top 3 für {JAHR}</h2>
              <ol className="ac-prio-liste">
                {a.top3.map((id, i) => (
                  <li key={id}>
                    <span className="ac-prio-nr">{i + 1}</span>
                    {THEMEN[id].titel}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <section className="ac-abschnitt">
            <div className="ac-abschnitt-kopf">
              <h2>Unsere Empfehlungen</h2>
              <span className="ac-legende">höchstens {MAX_EMPFEHLUNGEN}, nach euren Prioritäten</span>
            </div>
            {emp.liste.length ? (
              <div className="ac-empf-liste">
                {emp.liste.map((x, i) => (
                  <Empfehlung key={x.angebotId} x={x} nr={i + 1} paket={emp.paket} anpassen={anpassen} />
                ))}
              </div>
            ) : (
              <p className="ac-leerhinweis">
                Noch keine Empfehlung. Sobald Skalen bewertet sind oder der Partner seine Top 3 gewählt hat, erscheinen hier die passenden Bausteine.
              </p>
            )}

            <div className="ac-ergaenzen ac-nur-bildschirm">
              {emp.nochMoeglich.length ? (
                <label>
                  <span>Thema ergänzen</span>
                  <select
                    value=""
                    onChange={(ev) => {
                      const id = ev.target.value;
                      if (!id) return;
                      aendern((x) => {
                        setzePfad(x, ["anpassungen", id, "aus"], null);
                        setzePfad(x, ["anpassungen", id, "dazu"], true);
                      });
                    }}
                  >
                    <option value="">Auswählen …</option>
                    {emp.nochMoeglich.map((m) => (
                      <option key={m.angebotId} value={m.angebotId}>
                        {m.titel} ({m.themaTitel})
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {ausgeblendet.length ? (
                <button
                  type="button"
                  className="vc-btn vc-btn--rand vc-btn--sm"
                  onClick={() => aendern((x) => ausgeblendet.forEach((id) => setzePfad(x, ["anpassungen", id, "aus"], null)))}
                >
                  Entfernte wieder zeigen ({ausgeblendet.length})
                </button>
              ) : null}
            </div>

            {emp.liste.length ? (
              <div className="ac-summe">
                {emp.paket ? (
                  <>
                    <div className="ac-summe-zeile">
                      <span>Einzeln gebucht</span>
                      <span>{euro(emp.summe)}</span>
                    </div>
                    <div className="ac-summe-zeile ac-summe-paket">
                      <span>
                        <b>Als Paket</b> ({emp.paket.ids.length} Workshops im Betrieb, −{emp.paket.prozent} %)
                      </span>
                      <span>−{euro(emp.paket.rabatt)}</span>
                    </div>
                    <div className="ac-summe-zeile ac-summe-gesamt">
                      <span>Gesamt mit Paket</span>
                      <b>{euro(emp.paket.gesamt)}</b>
                    </div>
                  </>
                ) : (
                  <div className="ac-summe-zeile ac-summe-gesamt">
                    <span>Gesamt</span>
                    <b>{emp.liste.some((x) => x.preisFehlt) ? `${euro(emp.summe)} + Preis folgt` : euro(emp.summe)}</b>
                  </div>
                )}
                {e.hinweis ? <small>{e.hinweis}</small> : null}
              </div>
            ) : null}
          </section>

          {emp.inklusive.length ? (
            <section className="ac-abschnitt">
              <h2>Schon in eurer Partnerschaft enthalten</h2>
              <div className="ac-inklusive">
                {emp.inklusive.map((x) => (
                  <div key={x.id} className="ac-inklusive-karte">
                    <span className="ac-inklusive-haken">{Ic.haken}</span>
                    <div>
                      <b>{x.titel}</b>
                      <p>{x.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="ac-abschnitt">
            <h2>So geht es weiter</h2>
            <ol className="ac-weiter">
              <li>
                <b>Angebot</b>
                <span>Ihr bekommt von uns ein Angebot zu den Empfehlungen{emp.paket ? " mit Paketpreis" : ""}.</span>
              </li>
              <li>
                <b>Termine</b>
                <span>{zeitraeume.length ? `Wir schlagen Termine vor: ${zeitraeume.join(" · ")}.` : "Wir schlagen euch passende Termine vor."}</span>
              </li>
              <li>
                <b>Intern abstimmen</b>
                <span>Dieses Profil könnt ihr direkt weitergeben, zum Beispiel an Geschäftsführung oder Personalleitung. Bei Fragen kommen wir gern dazu.</span>
              </li>
            </ol>
          </section>

          <footer className="ac-blatt-fuss">
            NEST BildungsBar · info@nest-bildungsbar.de · nest-bildungsbar.de
          </footer>
        </article>
      </div>

      {panel ? (
        <Nachbereitung
          check={check}
          firma={firma}
          einstellungen={e}
          integrationen={integrationen}
          emp={emp}
          onZu={() => setPanel(false)}
          drucken={drucken}
          statusSetzen={statusSetzen}
          verwerfen={verwerfen}
          checkErsetzen={checkErsetzen}
          speichernJetzt={speichernJetzt}
        />
      ) : null}
    </main>
  );
}

function Empfehlung({ x, nr, paket, anpassen }) {
  const imPaket = paket?.ids.includes(x.angebotId);
  const wer = x.zielgruppe === "ausbildende" ? "Ausbildende" : "Azubis";
  const formatText = x.angebotId === "explore" ? (x.inklusive ? "Explore-Termin" : "weiterer Explore-Termin") : x.format === "offen" ? "Offener Termin mit anderen Betrieben" : "Workshop bei euch im Betrieb";

  return (
    <article className="ac-empf">
      <span className="ac-empf-nr">{nr}</span>
      <div className="ac-empf-inhalt">
        <span className="ac-empf-thema">{x.themaTitel}</span>
        <h3>{x.titel}</h3>
        <p>{x.text}</p>
        {x.gruende.length ? (
          <ul className="ac-empf-gruende" aria-label="Warum">
            {x.gruende.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        ) : null}
        <dl className="ac-empf-fakten">
          <div>
            <dt>Format</dt>
            <dd>{formatText}</dd>
          </div>
          {x.angebotId !== "explore" ? (
            <div>
              <dt>Teilnehmende</dt>
              <dd>{x.teilnehmende ? `${x.teilnehmende} ${wer}` : "–"}</dd>
            </div>
          ) : null}
          <div>
            <dt>Zeitraum</dt>
            <dd>{x.zeitraum}</dd>
          </div>
        </dl>

        <div className="ac-empf-steuerung ac-nur-bildschirm">
          {x.offenMoeglich ? (
            <div className="ac-umschalter" role="group" aria-label="Format">
              <button type="button" aria-pressed={x.format === "inhouse"} className={x.format === "inhouse" ? "is-an" : ""} onClick={() => anpassen(x.angebotId, "format", "inhouse")}>
                Im Betrieb
              </button>
              <button type="button" aria-pressed={x.format === "offen"} className={x.format === "offen" ? "is-an" : ""} onClick={() => anpassen(x.angebotId, "format", "offen")}>
                Offener Termin
              </button>
            </div>
          ) : null}
          {x.angebotId !== "explore" ? (
            <ZahlFeld klein id={`tn-${x.angebotId}`} label="Teilnehmende" wert={x.teilnehmende} max={999} onWert={(v) => anpassen(x.angebotId, "teilnehmende", v ?? 0)} />
          ) : null}
          <button type="button" className="ac-empf-weg" onClick={() => anpassen(x.angebotId, "aus", true)}>
            {Ic.zu}
            Entfernen
          </button>
        </div>
      </div>
      <div className="ac-empf-preis">
        <b>{x.inklusive ? "inklusive" : x.preisFehlt ? "Preis folgt" : euro(x.preis)}</b>
        <small>{x.einheit}</small>
        {imPaket ? <small className="ac-empf-paket">im Paket −{paket.prozent} %</small> : null}
        {x.alternative && x.alternative.preis > 0 ? (
          <small className="ac-empf-alt ac-nur-bildschirm">
            {x.alternative.text}: {euro(x.alternative.preis)}
          </small>
        ) : null}
      </div>
    </article>
  );
}

/* ---------- Nachbereitung: abschließen, PDF, Lexoffice, HubSpot ---------- */
function Nachbereitung({ check, firma, einstellungen, integrationen, emp, onZu, drucken, statusSetzen, verwerfen, checkErsetzen, speichernJetzt }) {
  const a = check.antworten;
  const r = a.rahmen || {};
  const o = a.offen || {};
  const [lex, setLex] = useState({ laeuft: false, text: "", link: "", art: "" });
  const [hub, setHub] = useState({ laeuft: false, text: "", art: "", treffer: null });
  const [statusFehler, setStatusFehler] = useState("");
  const [kopiert, setKopiert] = useState(false);
  const text = useMemo(() => zusammenfassung(firma.name, a, einstellungen), [firma.name, a, einstellungen]);

  useEffect(() => {
    const esc = (ev) => ev.key === "Escape" && onZu();
    document.addEventListener("keydown", esc);
    document.body.classList.add("vc-panel-offen");
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.classList.remove("vc-panel-offen");
    };
  }, [onZu]);

  async function lexoffice(neu = false) {
    setLex({ laeuft: true, text: "", link: "", art: "" });
    await speichernJetzt();
    try {
      const res = await fetch("/api/ausbildungscheck/lexoffice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: check.id, neu }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Nicht angelegt.");
      checkErsetzen(j.check);
      setLex({
        laeuft: false,
        art: "ok",
        link: j.link,
        text: j.kontaktGefunden ? "Angebotsentwurf beim vorhandenen Kunden angelegt." : "Angebotsentwurf angelegt (Kunde nicht gefunden, Adresse bitte in Lexoffice ergänzen).",
      });
    } catch (err) {
      setLex({ laeuft: false, art: "fehler", link: "", text: err.message });
    }
  }

  async function hubspot(firmaId) {
    setHub({ laeuft: true, text: "", art: "", treffer: null });
    await speichernJetzt();
    try {
      const res = await fetch("/api/ausbildungscheck/hubspot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: check.id, firmaId }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 409 && j.code === "AUSWAHL") {
        setHub({ laeuft: false, art: "", text: j.error, treffer: j.treffer });
        return;
      }
      if (!res.ok) throw new Error(j.error || "Nicht eingetragen.");
      checkErsetzen(j.check);
      setHub({ laeuft: false, art: "ok", text: `Notiz bei „${j.firma}“ angelegt.`, treffer: null });
    } catch (err) {
      setHub({ laeuft: false, art: "fehler", text: err.message, treffer: null });
    }
  }

  async function status(s) {
    setStatusFehler("");
    try {
      await statusSetzen(s);
    } catch (err) {
      setStatusFehler(err.message);
    }
  }

  async function kopieren() {
    try {
      await navigator.clipboard.writeText(text);
      setKopiert(true);
      setTimeout(() => setKopiert(false), 2000);
    } catch {
      setKopiert(false);
    }
  }

  const lexLink = lex.link || (check.lexoffice_id ? `${integrationen.lexofficeApp}/permalink/quotations/edit/${check.lexoffice_id}` : "");
  const abgeschlossen = check.status === "abgeschlossen";

  return (
    <>
      <div className="ac-schleier ac-nur-bildschirm" onClick={onZu} aria-hidden="true" />
      <aside className="ac-panel ac-nur-bildschirm" role="dialog" aria-modal="true" aria-label="Nachbereitung">
        <div className="ac-panel-kopf">
          <div>
            <span className="vc-eyebrow">Nachbereitung · nur intern</span>
            <h2>{firma.name}</h2>
          </div>
          <button type="button" className="vc-btn vc-btn--rand vc-btn--sm vc-btn--nurIcon" onClick={onZu} aria-label="Schließen">
            {Ic.zu}
          </button>
        </div>

        <div className="ac-panel-inhalt">
          <section className="ac-panel-block">
            <h3>1 · Gespräch abschließen</h3>
            <p>
              {abgeschlossen
                ? `Abgeschlossen am ${datumDe(check.abgeschlossen_am)}. Im Vertriebscockpit steht das Gespräch auf „geführt“.`
                : "Abschließen markiert das Gespräch im Vertriebscockpit als „geführt“."}
            </p>
            {abgeschlossen ? (
              <button type="button" className="vc-btn vc-btn--rand vc-btn--sm" onClick={() => status("entwurf")}>
                Wieder öffnen
              </button>
            ) : (
              <button type="button" className="vc-btn vc-btn--ink vc-btn--sm" onClick={() => status("abgeschlossen")}>
                {Ic.haken}
                Gespräch abschließen
              </button>
            )}
            {statusFehler ? <p className="ac-meldung ac-meldung--fehler">{statusFehler}</p> : null}
          </section>

          <section className="ac-panel-block">
            <h3>2 · Zusammenfassung für den Partner</h3>
            <p>Druckt das Ausbildungsprofil. Im Druckdialog „Als PDF sichern“ wählen und per Mail schicken.</p>
            <button type="button" className="vc-btn vc-btn--ink vc-btn--sm" onClick={drucken}>
              {Ic.drucken}
              PDF erstellen
            </button>
          </section>

          <section className="ac-panel-block">
            <h3>3 · Angebotsentwurf in Lexoffice</h3>
            <p>
              {emp.liste.filter((x) => !x.inklusive).length} Position{emp.liste.filter((x) => !x.inklusive).length === 1 ? "" : "en"}
              {emp.paket ? ` mit Paketrabatt ${emp.paket.prozent} %` : ""}. Wird als Entwurf angelegt, nicht versendet.
            </p>
            {!integrationen.lexoffice ? (
              <p className="ac-meldung">Noch nicht verbunden: In Vercel die Variable LEXOFFICE_API_KEY setzen.</p>
            ) : check.lexoffice_id ? (
              <div className="ac-knopfreihe">
                {lexLink ? (
                  <a className="vc-btn vc-btn--ink vc-btn--sm" href={lexLink} target="_blank" rel="noopener">
                    Entwurf öffnen
                  </a>
                ) : null}
                <button type="button" className="vc-btn vc-btn--rand vc-btn--sm" disabled={lex.laeuft} onClick={() => lexoffice(true)}>
                  {lex.laeuft ? "Legt an …" : "Neuen Entwurf anlegen"}
                </button>
              </div>
            ) : (
              <button type="button" className="vc-btn vc-btn--ink vc-btn--sm" disabled={lex.laeuft || !emp.liste.length} onClick={() => lexoffice(false)}>
                {lex.laeuft ? "Legt an …" : "Angebotsentwurf anlegen"}
              </button>
            )}
            {check.lexoffice_am && !lex.text ? <p className="ac-klein">Zuletzt angelegt am {datumDe(check.lexoffice_am)}.</p> : null}
            {lex.text ? <p className={`ac-meldung ac-meldung--${lex.art}`}>{lex.text}</p> : null}
          </section>

          <section className="ac-panel-block">
            <h3>4 · Eintrag in HubSpot</h3>
            <p>Legt die Zusammenfassung als Notiz am Unternehmen an.</p>
            {!integrationen.hubspot ? (
              <p className="ac-meldung">Noch nicht verbunden: In Vercel die Variable HUBSPOT_TOKEN setzen.</p>
            ) : (
              <button type="button" className="vc-btn vc-btn--ink vc-btn--sm" disabled={hub.laeuft} onClick={() => hubspot()}>
                {hub.laeuft ? "Trägt ein …" : check.hubspot_id ? "Erneut eintragen" : "In HubSpot eintragen"}
              </button>
            )}
            {check.hubspot_am && !hub.text ? <p className="ac-klein">Zuletzt eingetragen am {datumDe(check.hubspot_am)}.</p> : null}
            {hub.text ? <p className={`ac-meldung ac-meldung--${hub.art}`}>{hub.text}</p> : null}
            {hub.treffer ? (
              <ul className="ac-treffer">
                {hub.treffer.map((t) => (
                  <li key={t.id}>
                    <button type="button" className="vc-btn vc-btn--rand vc-btn--sm" onClick={() => hubspot(t.id)}>
                      {t.name}
                      {t.ort ? ` · ${t.ort}` : ""}
                      {t.domain ? ` · ${t.domain}` : ""}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="ac-panel-block">
            <h3>Intern aus dem Gespräch</h3>
            <dl className="ac-intern">
              <div><dt>Entscheidet</dt><dd>{r.entscheider || "–"}{r.entscheiderDabei ? ` (dabei: ${r.entscheiderDabei})` : ""}</dd></div>
              <div><dt>Budget {JAHR}</dt><dd>{r.budget || "–"}{r.budgetZeitpunkt ? ` · ${r.budgetZeitpunkt}` : ""}</dd></div>
              <div><dt>Zeitfenster</dt><dd>{monateText(r.monate) || "–"}{(r.tage || []).length ? ` · ${r.tage.join(", ")}` : ""}{r.dauer ? ` · ${r.dauer}` : ""}</dd></div>
              <div><dt>Offene Termine</dt><dd>{o.interesse || "–"}{monateText(o.monate) ? ` · ${monateText(o.monate)}` : ""}{o.tageszeit ? ` · ${o.tageszeit}` : ""}</dd></div>
              <div><dt>NESTplay & Portal</dt><dd>{partnerText(a.partner) || "–"}{a.flags?.nestplayWunsch ? ` · neues Spiel ${JAHR}: ${a.flags.nestplayWunsch}` : ""}</dd></div>
            </dl>
            <details className="ac-details">
              <summary>Zusammenfassung als Text</summary>
              <textarea readOnly value={text} rows={12} aria-label="Zusammenfassung" />
            </details>
            <button type="button" className="vc-btn vc-btn--rand vc-btn--sm" onClick={kopieren}>
              {Ic.kopie}
              {kopiert ? "Kopiert" : "Zusammenfassung kopieren"}
            </button>
          </section>

          <section className="ac-panel-block ac-panel-block--gefahr">
            <button
              type="button"
              className="ac-link-gefahr"
              onClick={() => {
                if (window.confirm(`Gespräch mit „${firma.name}“ wirklich verwerfen? Alle Antworten gehen verloren.`)) verwerfen().catch(() => {});
              }}
            >
              Gespräch verwerfen
            </button>
          </section>
        </div>
      </aside>
    </>
  );
}
