"use client";

import { useState } from "react";
import { ANGEBOTE, euro, offenerPreis } from "@/lib/ausbildungscheck";

/* Preise & Regeln. Leere Workshop-Preise nutzen den „Preis je Workshop“ aus den
   Zielen im Vertriebscockpit, NEST Explore den „Preis je Zusatzplatz“. */

const zuText = (v) => (v === null || v === undefined ? "" : String(v).replace(".", ","));

export default function Einstellungen({ einstellungen, integrationen, gespeichert }) {
  const e = einstellungen;
  const [werte, setWerte] = useState(() => ({
    preise: Object.fromEntries(Object.keys(ANGEBOTE).map((id) => [id, zuText(e.preise?.[id])])),
    offenStaffel: e.offenStaffel.map(zuText),
    offenBis: zuText(e.offenBis),
    paketRabatt: zuText(e.paketRabatt),
    mwst: String(e.mwst),
    gueltigTage: zuText(e.gueltigTage),
    hinweis: e.hinweis || "",
  }));
  const [status, setStatus] = useState({ art: "", text: "" });

  const setze = (feld, wert) => setWerte((w) => ({ ...w, [feld]: wert }));
  const setzePreis = (id, wert) => setWerte((w) => ({ ...w, preise: { ...w.preise, [id]: wert } }));
  const zahl = (t) => (t === "" ? "" : Number(String(t).replace(",", ".")));

  async function speichern(ev) {
    ev.preventDefault();
    setStatus({ art: "laeuft", text: "Speichert …" });
    try {
      const res = await fetch("/api/ausbildungscheck/einstellungen", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preise: Object.fromEntries(Object.entries(werte.preise).filter(([, v]) => v !== "").map(([id, v]) => [id, zahl(v)])),
          offenStaffel: werte.offenStaffel.map(zahl),
          offenBis: zahl(werte.offenBis),
          paketRabatt: zahl(werte.paketRabatt),
          mwst: zahl(werte.mwst),
          gueltigTage: zahl(werte.gueltigTage),
          hinweis: werte.hinweis,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Nicht gespeichert.");
      gespeichert(j.einstellungen);
      setStatus({ art: "ok", text: "Gespeichert." });
    } catch (err) {
      setStatus({ art: "fehler", text: err.message });
    }
  }

  const staffel = werte.offenStaffel.map((v) => Number(zahl(v)) || 0);

  return (
    <form className="ac-einstellungen" onSubmit={speichern}>
      <section className="ac-karte">
        <h2 className="ac-h2">Preise je Baustein (netto)</h2>
        <p className="ac-legende">
          Leer lassen = Standard aus den Zielen im Vertriebscockpit: Workshop {e.standardWorkshop ? euro(e.standardWorkshop) : "noch nicht gesetzt"}, NEST Explore
          Zusatzplatz {e.standardExplore ? euro(e.standardExplore) : "noch nicht gesetzt"}. Preise stehen nur in der Datenbank, nicht im Code.
        </p>
        <div className="ac-preisliste">
          {Object.entries(ANGEBOTE).map(([id, x]) => (
            <label key={id} className="ac-preis-zeile">
              <span>
                <b>{x.titel}</b>
                <small>
                  {id === "explore" ? "weiterer Termin (der erste ist inklusive)" : x.zielgruppe === "ausbildende" ? "für Ausbildende, im Betrieb" : x.offen ? "für Azubis, im Betrieb oder offen" : "im Betrieb"}
                </small>
              </span>
              <span className="ac-euro-feld">
                <input
                  type="text"
                  inputMode="decimal"
                  value={werte.preise[id]}
                  placeholder={String(id === "explore" ? e.standardExplore || "" : e.standardWorkshop || "")}
                  onChange={(ev) => setzePreis(id, ev.target.value.replace(/[^\d,.]/g, ""))}
                />
                €
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="ac-karte">
        <h2 className="ac-h2">Offene Termine (Einzelplätze)</h2>
        <p className="ac-legende">Preis je Azubi und offenem Termin. Ab dem 3. Azubi gilt der dritte Preis für jede weitere Person.</p>
        <div className="ac-raster ac-raster--3">
          {["1. Azubi", "2. Azubi", "ab dem 3. Azubi"].map((label, i) => (
            <label key={label} className="ac-feld">
              <span className="ac-feld-label">{label}</span>
              <span className="ac-euro-feld">
                <input
                  type="text"
                  inputMode="decimal"
                  value={werte.offenStaffel[i]}
                  onChange={(ev) => setze("offenStaffel", werte.offenStaffel.map((v, j) => (j === i ? ev.target.value.replace(/[^\d,.]/g, "") : v)))}
                />
                €
              </span>
            </label>
          ))}
        </div>
        <p className="ac-beispiel">
          Beispiel: 1 Azubi {euro(offenerPreis(1, staffel))} · 2 Azubis {euro(offenerPreis(2, staffel))} · 3 Azubis {euro(offenerPreis(3, staffel))} · 5 Azubis{" "}
          {euro(offenerPreis(5, staffel))}
        </p>
        <label className="ac-feld ac-feld--schmal">
          <span className="ac-feld-label">Offenen Termin empfehlen bis zu … Teilnehmenden</span>
          <input type="text" inputMode="numeric" value={werte.offenBis} onChange={(ev) => setze("offenBis", ev.target.value.replace(/\D/g, ""))} />
        </label>
      </section>

      <section className="ac-karte">
        <h2 className="ac-h2">Paket und Angebot</h2>
        <div className="ac-raster ac-raster--3">
          <label className="ac-feld">
            <span className="ac-feld-label">Paketrabatt ab 2 Workshops im Betrieb (%)</span>
            <input type="text" inputMode="numeric" value={werte.paketRabatt} onChange={(ev) => setze("paketRabatt", ev.target.value.replace(/\D/g, ""))} />
          </label>
          <label className="ac-feld">
            <span className="ac-feld-label">MwSt. im Lexoffice-Angebot</span>
            <select value={werte.mwst} onChange={(ev) => setze("mwst", ev.target.value)}>
              <option value="19">19 %</option>
              <option value="7">7 %</option>
              <option value="0">0 % (steuerfrei)</option>
            </select>
          </label>
          <label className="ac-feld">
            <span className="ac-feld-label">Angebot gültig (Tage)</span>
            <input type="text" inputMode="numeric" value={werte.gueltigTage} onChange={(ev) => setze("gueltigTage", ev.target.value.replace(/\D/g, ""))} />
          </label>
        </div>
        <label className="ac-feld">
          <span className="ac-feld-label">Hinweis unter den Preisen</span>
          <input type="text" value={werte.hinweis} maxLength={300} onChange={(ev) => setze("hinweis", ev.target.value)} />
        </label>
      </section>

      <section className="ac-karte">
        <h2 className="ac-h2">Verbindungen</h2>
        <ul className="ac-verbindungen">
          <li className={integrationen.lexoffice ? "is-ok" : ""}>
            <b>Lexoffice</b>
            <span>{integrationen.lexoffice ? "verbunden" : "nicht verbunden · LEXOFFICE_API_KEY in Vercel setzen"}</span>
          </li>
          <li className={integrationen.hubspot ? "is-ok" : ""}>
            <b>HubSpot</b>
            <span>{integrationen.hubspot ? "verbunden" : "nicht verbunden · HUBSPOT_TOKEN in Vercel setzen"}</span>
          </li>
        </ul>
      </section>

      <div className="ac-einstellungen-fuss">
        {status.text ? <span className={`ac-meldung ac-meldung--${status.art}`}>{status.text}</span> : null}
        <button type="submit" className="vc-btn vc-btn--gold" disabled={status.art === "laeuft"}>
          Speichern
        </button>
      </div>
    </form>
  );
}
