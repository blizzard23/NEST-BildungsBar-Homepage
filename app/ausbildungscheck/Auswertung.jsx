"use client";

import { useMemo } from "react";
import { ANGEBOTE, JAHR, MONATE, MONATE_LANG, SCHRITTE, THEMEN, auswertungGesamt, empfehlungen, euro, fortschritt, themenWerte } from "@/lib/ausbildungscheck";
import { Ic } from "./Bausteine";

/* Auswertung über alle Gespräche: Welche Themen kommen am häufigsten vor?
   Daraus ergeben sich die Themen für Ausbildungsdialoge, Netzwerktreffen und
   Podcast, und die Nachfrage nach offenen Terminen (Thema × Monat). */

const de = (n, d = 0) => Number(n || 0).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });

const FORMATE = [
  ["Ausbildungsdialog", "Austausch der Ausbildenden aus mehreren Betrieben"],
  ["Netzwerktreffen", "Impuls und Austausch für alle Partner"],
  ["Podcast-Folge", "Gespräch mit Partnern, die das Thema gut lösen"],
];

export default function Auswertung({ checks, firmaVon, einstellungen }) {
  const w = useMemo(() => auswertungGesamt(checks, einstellungen), [checks, einstellungen]);
  const k = w.kennzahlen;
  const maxPunkte = Math.max(1, ...w.themen.map((t) => t.punkte));
  const top = w.themen.filter((t) => t.punkte > 0 || t.bedarf > 0).slice(0, 3);
  const offen = w.offen.filter((o) => o.azubis > 0);
  const maxMonat = Math.max(1, ...offen.flatMap((o) => o.monate));
  const angebote = w.angebote.filter((x) => x.anzahl > 0);

  function exportieren() {
    const kopf = [
      "Unternehmen", "Status", "Datum", "Geführt von", "Gesprächspartner:in",
      "Azubis", "Abbrüche 2026", "Unbesetzt 2026", "Plätze 2027", "Neue Azubis 2027", "Ausbildende",
      ...Object.values(THEMEN).map((t) => `Skala ${t.kurz}`),
      "Top 1", "Top 2", "Top 3", "Empfehlungen", "Angebotswert (€)", "Budget", "Offene Termine: Interesse", "Offene Termine: Azubis", "Offene Termine: Monate",
    ];
    const zeilen = checks.map((c) => {
      const a = c.antworten || {};
      const tw = themenWerte(a);
      const emp = empfehlungen(a, einstellungen);
      const offenAzubis = Object.entries(a.offen?.anzahl || {}).map(([id, n]) => `${ANGEBOTE[id].titel}: ${n}`).join("; ");
      return [
        firmaVon(c).name, c.status, a.meta?.datum || "", a.meta?.gefuehrtVon || "", a.meta?.name || "",
        a.zahlen?.azubis ?? "", a.zahlen?.abbrueche ?? "", a.zahlen?.unbesetzt ?? "", a.zahlen?.plaetze27 ?? "", a.zahlen?.neue27 ?? "", a.zahlen?.ausbildende ?? "",
        ...Object.keys(THEMEN).map((id) => (tw[id] === null ? "" : de(tw[id], 1))),
        ...[0, 1, 2].map((i) => (a.top3?.[i] ? THEMEN[a.top3[i]].titel : "")),
        emp.liste.map((x) => x.titel).join("; "),
        de(emp.paket ? emp.paket.gesamt : emp.summe, 2),
        a.rahmen?.budget || "", a.offen?.interesse || "", offenAzubis, (a.offen?.monate || []).map((m) => MONATE[m - 1]).join(" "),
      ];
    });
    const csv = [kopf, ...zeilen]
      .map((z) => z.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";"))
      .join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ausbildungscheck-${JAHR}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!k.gespraeche) {
    return (
      <div className="ac-leer-karte">
        <h2>Noch keine Auswertung</h2>
        <p>Sobald die ersten Gespräche geführt sind, siehst du hier, welche Themen bei den Partnern vorne liegen und wann offene Termine gefragt sind.</p>
      </div>
    );
  }

  const inArbeit = checks.filter((c) => c.status !== "abgeschlossen" && fortschritt(c.antworten).anzahl > 0).length;

  return (
    <div className="ac-auswertung">
      <div className="ac-auswertung-kopf">
        <p>
          {k.gespraeche} {k.gespraeche === 1 ? "Gespräch" : "Gespräche"} mit Antworten, davon {k.abgeschlossen} abgeschlossen und {inArbeit} in Arbeit. Grundlage sind alle
          Gespräche, auch die noch nicht abgeschlossenen.
        </p>
        <button type="button" className="vc-btn vc-btn--rand vc-btn--sm" onClick={exportieren}>
          {Ic.export}
          Export (CSV)
        </button>
      </div>

      <div className="ac-kacheln">
        <Kachel wert={de(k.azubis)} label="Azubis bei diesen Partnern" />
        <Kachel wert={de(k.neue27)} label={`Neue Azubis ${JAHR}`} />
        <Kachel wert={de(k.abbrueche)} label="Abbrüche 2026" />
        <Kachel wert={de(k.unbesetzt)} label="Unbesetzte Plätze 2026" />
        <Kachel wert={euro(k.volumen)} label="Wert aller Empfehlungen" />
      </div>

      <section className="ac-karte">
        <div className="ac-karte-kopfzeile">
          <h2 className="ac-h2">Häufigste Themen</h2>
          <span className="ac-legende">Punkte aus den Top 3 der Partner (Platz 1 = 3, Platz 2 = 2, Platz 3 = 1)</span>
        </div>
        <table className="ac-tabelle ac-tabelle--themen">
          <thead>
            <tr>
              <th>Thema</th>
              <th className="ac-balken-spalte">Punkte</th>
              <th className="ac-num">In Top 3</th>
              <th className="ac-num" title="Skala im Schnitt 2 oder schlechter">Klarer Bedarf</th>
              <th className="ac-num">Ø Skala</th>
            </tr>
          </thead>
          <tbody>
            {w.themen.map((t) => (
              <tr key={t.id}>
                <td>
                  <b>{t.titel}</b>
                  <small>{ANGEBOTE[t.angebot].titel}</small>
                </td>
                <td className="ac-balken-spalte">
                  <span className="ac-balken-zeile" title={`${t.titel}: ${t.punkte} Punkte`}>
                    <span className="ac-balken">
                      <i style={{ width: `${(t.punkte / maxPunkte) * 100}%` }} />
                    </span>
                    <span className="ac-balken-wert">{t.punkte}</span>
                  </span>
                </td>
                <td className="ac-num">{t.nennungen}</td>
                <td className="ac-num">{t.bedarf}</td>
                <td className="ac-num">{t.schnitt === null ? "–" : de(t.schnitt, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {top.length ? (
        <section className="ac-karte">
          <h2 className="ac-h2">Themen für Ausbildungsdialoge, Netzwerktreffen und Podcast</h2>
          <p className="ac-legende">Vorschlag aus den drei stärksten Themen. Was bei vielen Partnern oben steht, interessiert auch alle anderen.</p>
          <div className="ac-formate">
            {top.map((t, i) => (
              <div key={t.id} className="ac-format">
                <span className="ac-format-art">{FORMATE[i][0]}</span>
                <b>{t.titel}</b>
                <small>
                  {t.nennungen} × in den Top 3 · {t.bedarf} × klarer Bedarf
                </small>
                <p>{FORMATE[i][1]}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="ac-karte">
        <div className="ac-karte-kopfzeile">
          <h2 className="ac-h2">Offene Termine: Nachfrage nach Thema und Monat</h2>
          <span className="ac-legende">
            {k.offenInteresse} {k.offenInteresse === 1 ? "Partner hat" : "Partner haben"} Interesse · Zahl = genannte Azubis im Monat
          </span>
        </div>
        {offen.length ? (
          <div className="ac-scroll">
            <table className="ac-tabelle ac-tabelle--offen">
              <thead>
                <tr>
                  <th>Workshop</th>
                  <th className="ac-num">Betriebe</th>
                  <th className="ac-num">Azubis</th>
                  <th className="ac-num">Umsatz</th>
                  {MONATE.map((m) => (
                    <th key={m} className="ac-monat">{m}</th>
                  ))}
                  <th>Vorschlag</th>
                </tr>
              </thead>
              <tbody>
                {offen.map((o) => (
                  <tr key={o.id}>
                    <td><b>{o.titel}</b></td>
                    <td className="ac-num">{o.betriebe}</td>
                    <td className="ac-num">{o.azubis}</td>
                    <td className="ac-num">{euro(o.umsatz)}</td>
                    {o.monate.map((n, i) => (
                      <td
                        key={i}
                        className={`ac-monat ac-heat ac-heat--${n ? Math.min(4, Math.ceil((n / maxMonat) * 4)) : 0}`}
                        title={`${o.titel} im ${MONATE_LANG[i]}: ${n} Azubis`}
                      >
                        {n || ""}
                      </td>
                    ))}
                    <td>{o.besterMonat ? `Termin im ${MONATE_LANG[o.besterMonat - 1]}` : "Monat offen"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="ac-leerhinweis">Noch keine Azubis für offene Termine genannt.</p>
        )}
      </section>

      <div className="ac-zweispaltig">
        <section className="ac-karte">
          <h2 className="ac-h2">Empfohlene Bausteine</h2>
          {angebote.length ? (
            <table className="ac-tabelle">
              <thead>
                <tr>
                  <th>Baustein</th>
                  <th className="ac-num">Partner</th>
                  <th className="ac-num">Wert</th>
                </tr>
              </thead>
              <tbody>
                {angebote.map((x) => (
                  <tr key={x.id}>
                    <td>{x.titel}</td>
                    <td className="ac-num">{x.anzahl}</td>
                    <td className="ac-num">{euro(x.summe)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="ac-leerhinweis">Noch keine Empfehlungen.</p>
          )}
        </section>
        <section className="ac-karte">
          <h2 className="ac-h2">Budget {JAHR}</h2>
          <table className="ac-tabelle">
            <tbody>
              {Object.entries(w.budget).map(([b, n]) => (
                <tr key={b}>
                  <td>{b}</td>
                  <td className="ac-num">{n}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="ac-legende">Stand aus Schritt {SCHRITTE.findIndex((s) => s.rahmen) + 1} „Rahmen“.</p>
        </section>
      </div>
    </div>
  );
}

function Kachel({ wert, label }) {
  return (
    <div className="ac-kachel">
      <b>{wert}</b>
      <span>{label}</span>
    </div>
  );
}
