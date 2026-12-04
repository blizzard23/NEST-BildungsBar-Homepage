"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { STUFE_TEXT } from "./ExploreGutschein";
import { firmenSchluessel } from "./FirmenAuswahl";

/* Admin: NEST-Explore-Jahresgutscheine der Partnerunternehmen.

   Je nach Kooperation hat ein Partner pro Jahr 1 bis 3 Codes (klein 1,
   mittel 2, groß 3; Stufe aus dem Vertriebscockpit, hier von Hand
   änderbar). Die Codes gehören dem Unternehmen, alle Logins der Firma sehen
   dieselben Codes.

   Daten aus admin_explore_jahresgutscheine (nur info@nest-bildungsbar.de,
   siehe supabase/partner-kooperation.sql). Für ein laufendes Gutscheinjahr
   stellt die Funktion fehlende Codes gleich aus. Logins, deren E-Mail-Domain
   nicht zum Partner passt, werden hier geprüft und zugeordnet. */

const FILTER = [
  ["offen", "Noch nicht eingelöst"],
  ["eingeloest", "Eingelöst"],
  ["gesperrt", "Gesperrt"],
  ["alle", "Alle"],
];

const STUFEN = [
  ["", "aus dem Vertriebscockpit"],
  ["klein", "Klein · 1 Platz"],
  ["mittel", "Mittel · 2 Plätze"],
  ["gross", "Groß · 3 Plätze"],
  ["keine", "Keine Gutscheine"],
];

function datumKurz(iso) {
  if (!iso) return "";
  const d = new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso);
  if (isNaN(d)) return "";
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// Status eines Codes für Filter, Badge und Export
function statusVon(z) {
  if (z.eingeloest_am) return "eingeloest";
  if (z.verwaist) return "verfallen";
  if (z.gesperrt) return "gesperrt";
  if (z.ueber_kontingent) return "ueber";
  return "offen";
}
const STATUS_TEXT = {
  eingeloest: "eingelöst",
  offen: "noch offen",
  gesperrt: "gesperrt",
  ueber: "über Kontingent",
  verfallen: "Partner gelöscht",
};

function csvFeld(v) {
  const s = v == null ? "" : String(v);
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Vorschlag für die Zuordnung: Partner mit ähnlichem Namen wie im Login angegeben
function namensVorschlag(auswahl, firma) {
  const k = firmenSchluessel(firma);
  if (!k || k.length < 3) return "";
  const t = (auswahl || []).find((p) => {
    const pk = firmenSchluessel(p.name);
    return pk === k || pk.startsWith(k) || k.startsWith(pk);
  });
  return t ? t.id : "";
}

export default function AdminExploreGutscheine() {
  const [jahr, setJahr] = useState(null);
  const [daten, setDaten] = useState(null);
  const [fehler, setFehler] = useState("");
  const [filter, setFilter] = useState("offen");
  const [suche, setSuche] = useState("");
  const [busy, setBusy] = useState("");
  const [kopiert, setKopiert] = useState("");
  const [wahl, setWahl] = useState({}); // user_id -> partner-ID in der Zuordnungsliste

  const laden = useCallback(async (j) => {
    const { data, error } = await supabase.rpc("admin_explore_jahresgutscheine", j ? { p_jahr: j } : {});
    if (error) { setFehler("Jahresgutscheine konnten nicht geladen werden: " + error.message); return; }
    setFehler("");
    setDaten(data);
    setJahr(data.jahr);
  }, []);
  useEffect(() => { laden(null); }, [laden]);

  const firmen = useMemo(() => (daten && daten.firmen) || [], [daten]);
  const auswahl = (daten && daten.auswahl) || [];

  // Eine Zeile pro Code; Codes ohne Partner hinten an
  const zeilen = useMemo(() => {
    const z = [];
    firmen.forEach((f) => {
      const logins = (f.konten || []).filter((k) => k.geprueft).map((k) => k.email);
      (f.gutscheine || []).forEach((g) => z.push({ ...g, firma: f.name, firma_id: f.id, stufe: f.stufe, kontingent: f.kontingent, logins }));
    });
    ((daten && daten.verwaist) || []).forEach((g) => z.push({ ...g, verwaist: true, logins: [] }));
    return z;
  }, [daten, firmen]);

  // Logins, die noch geprüft bzw. zugeordnet werden müssen
  const inPruefung = useMemo(() => firmen.flatMap((f) =>
    (f.konten || []).filter((k) => !k.geprueft).map((k) => ({ ...k, partner_id: f.id, partner_name: f.name }))
  ), [firmen]);
  const ohnePartner = (daten && daten.ohne_partner) || [];

  const zaehler = useMemo(() => {
    const z = { eingeloest: 0, offen: 0, gesperrt: 0, ueber: 0, verfallen: 0 };
    zeilen.forEach((r) => { z[statusVon(r)]++; });
    return z;
  }, [zeilen]);
  const gueltig = zaehler.eingeloest + zaehler.offen;
  const anteil = gueltig ? Math.round((zaehler.eingeloest / gueltig) * 100) : 0;
  const partnerMitOffen = new Set(zeilen.filter((r) => statusVon(r) === "offen").map((r) => r.firma_id)).size;

  const sichtbar = zeilen.filter((r) => {
    const st = statusVon(r);
    if (filter === "offen" && st !== "offen") return false;
    if (filter === "eingeloest" && st !== "eingeloest") return false;
    if (filter === "gesperrt" && !["gesperrt", "ueber", "verfallen"].includes(st)) return false;
    const q = suche.trim().toLowerCase();
    if (!q) return true;
    return [r.firma, r.code, r.eingeloest_von, r.schule, ...(r.logins || [])].some((v) => String(v || "").toLowerCase().includes(q));
  });
  const anzahlFilter = {
    offen: zaehler.offen,
    eingeloest: zaehler.eingeloest,
    gesperrt: zaehler.gesperrt + zaehler.ueber + zaehler.verfallen,
    alle: zeilen.length,
  };

  async function aufruf(id, anfrage, fehlerText) {
    setBusy(id);
    const { error } = await anfrage();
    setBusy("");
    if (error) { setFehler(fehlerText + ": " + error.message); return; }
    laden(jahr);
  }

  function sperren(r, gesperrt) {
    if (gesperrt && !window.confirm(`Code für Platz ${r.nummer || 1} von „${r.firma}" sperren? Das Unternehmen sieht ihn dann nicht mehr und kann ihn nicht einlösen.`)) return;
    aufruf(r.gutschein_id, () => supabase.from("messe_gutscheine").update({ gesperrt }).eq("id", r.gutschein_id), "Speichern fehlgeschlagen");
  }

  // Einlösung zurücknehmen, z. B. wenn die Buchung storniert wurde. Solange die
  // Buchung noch besteht, bleibt der Knopf weg, sonst wäre der Platz doppelt frei.
  function freigeben(r) {
    if (!window.confirm(`Code von „${r.firma}" wieder freigeben? Das Unternehmen kann ihn danach erneut für einen Termin in ${jahr} einlösen.`)) return;
    aufruf(r.gutschein_id, () => supabase.from("messe_gutscheine")
      .update({ eingeloest_am: null, eingeloest_von: null, buchung_id: null })
      .eq("id", r.gutschein_id), "Freigeben fehlgeschlagen");
  }

  function zuordnen(k, partnerId) {
    if (!partnerId) return;
    aufruf("k" + k.user_id, () => supabase.rpc("admin_partner_zuordnen", { p_user: k.user_id, p_firma: partnerId }), "Zuordnen fehlgeschlagen");
  }
  function zuordnungEntfernen(k) {
    if (!window.confirm(`Zuordnung von ${k.email} zu „${k.partner_name}" entfernen? Der Login sieht dann keine Gutscheine dieses Partners.`)) return;
    aufruf("k" + k.user_id, () => supabase.rpc("admin_partner_zuordnen", { p_user: k.user_id, p_firma: null }), "Entfernen fehlgeschlagen");
  }
  function stufeSetzen(f, stufe) {
    aufruf("f" + f.id, () => supabase.rpc("admin_partner_stufe", { p_firma: f.id, p_stufe: stufe || null }), "Stufe speichern fehlgeschlagen");
  }

  async function kopieren(code) {
    try { await navigator.clipboard.writeText(code); setKopiert(code); setTimeout(() => setKopiert(""), 1500); }
    catch { window.prompt("Code zum Kopieren:", code); }
  }

  function exportieren() {
    const kopf = ["Unternehmen", "Kooperation", "Platz", "Logins", "Code", "Status", "Eingelöst am", "Eingelöst von", "Termin", "Schule"];
    const liste = sichtbar.map((r) => [
      r.firma, STUFE_TEXT[r.stufe] || "", r.nummer && r.kontingent ? `${r.nummer}/${r.kontingent}` : r.nummer,
      (r.logins || []).join(", "), r.code, STATUS_TEXT[statusVon(r)], datumKurz(r.eingeloest_am),
      r.eingeloest_von, r.termin_datum ? datumKurz(r.termin_datum) : r.termin_text, r.schule,
    ]);
    const csv = "﻿" + [kopf, ...liste].map((z) => z.map(csvFeld).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url; a.download = `explore-gutscheine-${jahr}-${filter}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Erinnerung an alle Logins von Partnern mit noch offenen Codes (BCC)
  const offeneMails = [...new Set(zeilen.filter((r) => statusVon(r) === "offen").flatMap((r) => r.logins || []))];
  const erinnerung = "mailto:?bcc=" + encodeURIComponent(offeneMails.join(","))
    + "&subject=" + encodeURIComponent(`Eure NEST-Explore-Gutscheine ${jahr}`)
    + "&body=" + encodeURIComponent(
      `Hallo,\n\nin eurer NEST-Partnerschaft sind ${jahr} je nach Kooperation ein bis drei Termine NEST Explore enthalten. Eure Gutscheincodes findet ihr im Partner-Login unter „NEST Explore“:\nhttps://nest-bildungsbar.de/partner-portal#abschnitt-messe\n\nDie Codes gelten für Termine in ${jahr} und lassen sich bis zum 31.12.${jahr} einlösen. Bucht dafür im Terminkalender mit eurer Firmen-E-Mail-Adresse:\nhttps://nest-explore.de/terminkalender\n\nViele Grüße\nEuer NEST-Team`
    );

  function zuordnungsZeile(k, pruefung) {
    const gewaehlt = wahl[k.user_id] ?? (pruefung ? k.partner_id : namensVorschlag(auswahl, k.firma));
    return (
      <div key={k.user_id} className="ex-adm-zeile ex-adm-zeile--konto" role="row">
        <div className="ex-adm-firma" role="cell">
          <b>{k.email}</b>
          <small>
            {k.firma ? <>angegeben: „{k.firma}"</> : "ohne Firmenangabe"}
            {k.registriert_am ? <> · registriert {datumKurz(k.registriert_am)}</> : null}
            {!k.bestaetigt ? <> · <span className="ex-adm-warn">E-Mail nicht bestätigt</span></> : null}
          </small>
        </div>
        <div className="ex-adm-status" role="cell">
          {pruefung
            ? <span className="as-badge">wählt „{k.partner_name}"</span>
            : <span className="as-badge as-badge--aus">kein Partner</span>}
        </div>
        <div className="ex-adm-zuordnen" role="cell">
          <select value={gewaehlt || ""} onChange={(e) => setWahl((w) => ({ ...w, [k.user_id]: e.target.value }))} aria-label={`Partner für ${k.email}`}>
            <option value="">Partner wählen …</option>
            {auswahl.map((p) => (
              <option key={p.id} value={p.id}>{p.name}{p.kontingent ? ` (${p.kontingent})` : " (ohne Gutscheine)"}{p.aktiv ? "" : " – inaktiv"}</option>
            ))}
          </select>
        </div>
        <div className="ex-adm-aktionen" role="cell">
          <button type="button" className="btn btn-primary" disabled={!gewaehlt || busy === "k" + k.user_id} onClick={() => zuordnen(k, gewaehlt)}>
            {pruefung && gewaehlt === k.partner_id ? "Bestätigen" : "Zuordnen"}
          </button>
          {pruefung ? <button type="button" className="btn btn-outline" disabled={busy === "k" + k.user_id} onClick={() => zuordnungEntfernen(k)}>Ablehnen</button> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="ex-adm">
      <div id="abschnitt-explore-gutscheine" style={{ scrollMarginTop: "84px" }} aria-hidden="true"></div>
      <div className="as-admin-kopf">
        <h3 style={{ fontSize: "20px", fontWeight: 800, color: "var(--navy)", margin: 0 }}>NEST Explore – Jahresgutscheine</h3>
        {daten && daten.jahre && daten.jahre.length > 1 ? (
          <div className="ex-adm-jahre" role="tablist" aria-label="Gutscheinjahr">
            {daten.jahre.map((j) => (
              <button key={j} type="button" role="tab" aria-selected={j === jahr} className={"ex-adm-chip" + (j === jahr ? " is-on" : "")} onClick={() => laden(j)}>{j}</button>
            ))}
          </div>
        ) : null}
      </div>
      <p className="as-klein" style={{ marginTop: "-8px" }}>
        Partnerunternehmen bekommen pro Jahr je nach Kooperation kostenfreie Explore-Plätze: klein 1, mittel 2, groß 3
        (Stufe aus dem Beitrag im Vertriebscockpit). Die Codes gehören dem Unternehmen, alle zugeordneten Logins sehen
        dieselben. Sie gelten nur für Termine im Gutscheinjahr, sind bis 31.12. einlösbar (die Codes fürs Folgejahr gibt
        es ab 1. Dezember) und nicht übertragbar: Beim Buchen muss die E-Mail-Adresse zum Unternehmen passen.
      </p>

      {fehler ? <p className="as-fehler" style={{ marginBottom: "12px" }}>{fehler}</p> : null}
      {!daten && !fehler ? <p className="as-klein">Lädt …</p> : null}

      {daten ? (
        <>
          <div className="ex-adm-zahlen">
            <div className="ex-adm-zahl">
              <span>Eingelöst</span>
              <b>{zaehler.eingeloest}<small> / {gueltig}</small></b>
              <div className="ex-adm-balken" aria-hidden="true"><i style={{ width: anteil + "%" }}></i></div>
            </div>
            <div className="ex-adm-zahl"><span>Noch nicht eingelöst</span><b>{zaehler.offen}</b><small>bei {partnerMitOffen} {partnerMitOffen === 1 ? "Partner" : "Partnern"}</small></div>
            <div className="ex-adm-zahl">
              <span>Logins prüfen</span><b>{inPruefung.length}</b>
              <small>{ohnePartner.length ? `+ ${ohnePartner.length} ohne Partnerunternehmen` : "alle zugeordnet"}</small>
            </div>
          </div>
          {!daten.ausgegeben ? <p className="as-klein">Für {jahr} werden keine Codes mehr ausgegeben oder eingelöst. Hier seht ihr den Stand am Jahresende.</p> : null}

          {inPruefung.length ? (
            <div className="ex-adm-block">
              <h4 className="ex-adm-titel">Zuordnung prüfen</h4>
              <p className="as-klein">Diese Logins haben einen Partner gewählt, ihre E-Mail-Domain ist dem Partner aber noch nicht bekannt. Nach dem Bestätigen sehen sie die Codes; die Domain wird beim Partner gemerkt.</p>
              <div className="ex-adm-tabelle" role="table" aria-label="Logins in Prüfung">
                {inPruefung.map((k) => zuordnungsZeile(k, true))}
              </div>
            </div>
          ) : null}

          {ohnePartner.length ? (
            <details className="ex-adm-block">
              <summary className="ex-adm-titel">Logins ohne Partnerunternehmen ({ohnePartner.length})</summary>
              <p className="as-klein">Ohne Zuordnung gibt es keine Gutscheine. Ist eins davon ein NEST-Partner, hier den Partner wählen.</p>
              <div className="ex-adm-tabelle" role="table" aria-label="Logins ohne Partner">
                {ohnePartner.map((k) => zuordnungsZeile(k, false))}
              </div>
            </details>
          ) : null}

          <details className="ex-adm-block">
            <summary className="ex-adm-titel">Kooperation je Partner ({firmen.length})</summary>
            <p className="as-klein">Die Stufe kommt aus dem Beitrag im Vertriebscockpit. Hier lässt sie sich je Partner von Hand festlegen; wird sie kleiner, sind die überzähligen offenen Codes gesperrt.</p>
            <div className="ex-adm-tabelle" role="table" aria-label="Kooperation je Partner">
              {firmen.map((f) => (
                <div key={f.id} className="ex-adm-zeile ex-adm-zeile--konto" role="row">
                  <div className="ex-adm-firma" role="cell">
                    <b>{f.name}</b>
                    <small>{(f.konten || []).filter((k) => k.geprueft).map((k) => k.email).join(", ") || "kein bestätigter Login"}</small>
                  </div>
                  <div className="ex-adm-status" role="cell">
                    <span className={"as-badge" + (f.kontingent ? " as-badge--ok" : " as-badge--aus")}>
                      {f.stufe ? STUFE_TEXT[f.stufe] : "keine Kooperation"} · {f.kontingent} {f.kontingent === 1 ? "Platz" : "Plätze"}
                    </span>
                    <small>
                      Cockpit: {f.im_cockpit ? (f.stufe_cockpit ? STUFE_TEXT[f.stufe_cockpit] : "ohne Beitrag") : "nicht verknüpft"}
                      {f.domains && f.domains.length ? <> · {f.domains.map((d) => "@" + d).join(", ")}</> : null}
                    </small>
                  </div>
                  <div className="ex-adm-zuordnen" role="cell">
                    <select value={f.stufe_manuell || ""} disabled={busy === "f" + f.id} onChange={(e) => stufeSetzen(f, e.target.value)} aria-label={`Stufe für ${f.name}`}>
                      {STUFEN.map(([w, t]) => <option key={w} value={w}>{t}</option>)}
                    </select>
                  </div>
                  <div className="ex-adm-aktionen" role="cell"></div>
                </div>
              ))}
            </div>
            {daten.partner_ohne_login && daten.partner_ohne_login.length ? (
              <p className="as-klein" style={{ marginTop: "10px" }}>
                Noch ohne Login ({daten.partner_ohne_login.length}): {daten.partner_ohne_login.map((p) => `${p.name} (${p.kontingent})`).join(", ")}
              </p>
            ) : null}
          </details>

          <div className="ex-adm-leiste">
            <div className="ex-adm-filter">
              {FILTER.map(([k, label]) => (
                <button key={k} type="button" className={"ex-adm-chip" + (filter === k ? " is-on" : "")} onClick={() => setFilter(k)}>
                  {label} <span>{anzahlFilter[k]}</span>
                </button>
              ))}
            </div>
            <div className="ex-adm-werkzeuge">
              <input className="ex-adm-suche" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Unternehmen, E-Mail oder Code …" aria-label="Liste durchsuchen" />
              <button type="button" className="btn btn-outline" onClick={exportieren} disabled={!sichtbar.length}>CSV</button>
              {daten.ausgegeben && offeneMails.length ? <a className="btn btn-outline" href={erinnerung}>Erinnern ({offeneMails.length})</a> : null}
            </div>
          </div>

          <div className="ex-adm-tabelle" role="table" aria-label={`Jahresgutscheine ${jahr}`}>
            {!sichtbar.length ? <p className="as-klein" style={{ padding: "18px" }}>Keine Einträge in dieser Ansicht.</p> : null}
            {sichtbar.map((r) => {
              const st = statusVon(r);
              const buchungWeg = st === "eingeloest" && (!r.buchung_id || r.buchung_status === "abgelehnt");
              const andereFirma = st === "eingeloest" && r.eingeloest_von && r.firma && r.eingeloest_von.trim().toLowerCase() !== r.firma.trim().toLowerCase();
              return (
                <div key={r.gutschein_id} className="ex-adm-zeile" role="row">
                  <div className="ex-adm-firma" role="cell">
                    <b>{r.firma || "Unbekannt"}</b>
                    <small>
                      Platz {r.nummer || 1}{r.kontingent && (r.nummer || 1) <= r.kontingent ? ` von ${r.kontingent}` : ""}
                      {r.stufe ? <> · {STUFE_TEXT[r.stufe]}</> : null}
                      {r.logins && r.logins.length ? <> · {r.logins.join(", ")}</> : null}
                    </small>
                  </div>
                  <div className="ex-adm-code" role="cell">
                    {r.code ? (
                      <button type="button" className="ex-adm-codebtn" onClick={() => kopieren(r.code)} title="Code kopieren">
                        <code>{r.code}</code><span>{kopiert === r.code ? "kopiert ✓" : "kopieren"}</span>
                      </button>
                    ) : <small className="ex-adm-leise">kein Code</small>}
                  </div>
                  <div className="ex-adm-status" role="cell">
                    <span className={"as-badge" + (st === "eingeloest" ? " as-badge--ok" : st === "offen" ? "" : " as-badge--aus")}>{STATUS_TEXT[st]}</span>
                    {st === "eingeloest" ? (
                      <small>
                        am {datumKurz(r.eingeloest_am)}
                        {r.termin_datum || r.termin_text ? <> · Termin {r.termin_datum ? datumKurz(r.termin_datum) : r.termin_text}</> : null}
                        {r.schule ? <> · {r.schule}</> : null}
                        {r.buchung_email ? <> · gebucht mit {r.buchung_email}</> : null}
                      </small>
                    ) : null}
                    {st === "ueber" ? <small>Kooperation hat nur {r.kontingent} {r.kontingent === 1 ? "Platz" : "Plätze"}</small> : null}
                    {buchungWeg ? <small className="ex-adm-warn">Buchung {r.buchung_id ? "abgelehnt" : "gelöscht"}</small> : null}
                    {andereFirma ? <small className="ex-adm-warn">als „{r.eingeloest_von}" gebucht</small> : null}
                  </div>
                  <div className="ex-adm-aktionen" role="cell">
                    {buchungWeg ? <button type="button" className="btn btn-outline" disabled={busy === r.gutschein_id} onClick={() => freigeben(r)}>Wieder freigeben</button> : null}
                    {r.gutschein_id && st === "offen" ? <button type="button" className="btn btn-danger" disabled={busy === r.gutschein_id} onClick={() => sperren(r, true)}>Sperren</button> : null}
                    {st === "gesperrt" ? <button type="button" className="btn btn-outline" disabled={busy === r.gutschein_id} onClick={() => sperren(r, false)}>Entsperren</button> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
