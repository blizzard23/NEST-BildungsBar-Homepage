"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GESAMT_MINUTEN, JAHR, SCHRITTE, fortschritt, leereAntworten } from "@/lib/ausbildungscheck";
import { Ic } from "./Bausteine";
import Interview from "./Interview";
import Ergebnis from "./Ergebnis";
import Auswertung from "./Auswertung";
import Einstellungen from "./Einstellungen";
import Termine, { termineNachFirma, terminKurz } from "./Termine";
import { geheZu } from "./hilfe";

/* Ausbildungscheck – Rahmen der App: Daten laden, Navigation über den
   URL-Anker (Zurück-Taste des Tablets funktioniert), automatisch speichern.
   Jede Änderung liegt sofort zusätzlich im Browser (localStorage). Fällt das
   WLAN beim Partner aus, geht nichts verloren: Die App speichert nach, sobald
   die Verbindung wieder da ist. */

const LOKAL = "ac-entwurf-";
const LETZTE_PERSON = "ac-gefuehrt-von";

export function vollstaendig(a) {
  const l = leereAntworten();
  const x = a && typeof a === "object" ? a : {};
  return {
    ...l,
    ...x,
    meta: { ...(x.meta || {}) },
    offen: { ...l.offen, ...(x.offen || {}), anzahl: { ...(x.offen?.anzahl || {}) } },
    top3: Array.isArray(x.top3) ? x.top3 : [],
  };
}

function routeAusHash(hash) {
  const teile = (hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
  if (teile[0] === "gespraech" && teile[1]) {
    return { name: "interview", id: teile[1], schritt: Math.min(SCHRITTE.length, Math.max(1, Number(teile[2]) || 1)) };
  }
  if (teile[0] === "ergebnis" && teile[1]) return { name: "ergebnis", id: teile[1] };
  if (teile[0] === "termine") return { name: "termine" };
  if (teile[0] === "auswertung") return { name: "auswertung" };
  if (teile[0] === "einstellungen") return { name: "einstellungen" };
  return { name: "liste" };
}

const lokalLesen = (id) => {
  try {
    return JSON.parse(localStorage.getItem(LOKAL + id) || "null");
  } catch {
    return null;
  }
};
const heute = () => new Date().toISOString().slice(0, 10);
const uhrzeit = () => new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

export default function App() {
  const [route, setRoute] = useState({ name: "liste" });
  const [checks, setChecks] = useState({});
  const [basis, setBasis] = useState(null); // { firmen, einstellungen, integrationen }
  const [termine, setTermine] = useState([]); // Buchungen von /jahresgespraech
  const [termineHinweis, setTermineHinweis] = useState("");
  const [ladeFehler, setLadeFehler] = useState("");
  const [speicher, setSpeicher] = useState({ art: "", text: "" });
  const [hinweis, setHinweis] = useState("");

  const checksRef = useRef({});
  const offen = useRef(new Set());
  const timer = useRef(null);
  const laeuft = useRef(false);

  useEffect(() => {
    checksRef.current = checks;
  }, [checks]);

  /* ---------- Navigation ---------- */
  useEffect(() => {
    const lesen = () => {
      setRoute(routeAusHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    lesen();
    window.addEventListener("hashchange", lesen);
    return () => window.removeEventListener("hashchange", lesen);
  }, []);

  /* ---------- Speichern ---------- */
  const speichernJetzt = useCallback(async () => {
    if (laeuft.current) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => speichernJetzt(), 400);
      return;
    }
    const ids = [...offen.current];
    if (!ids.length) return;
    laeuft.current = true;
    setSpeicher({ art: "laeuft", text: "Speichert …" });
    let fehlerText = "";
    for (const id of ids) {
      const c = checksRef.current[id];
      offen.current.delete(id);
      if (!c) continue;
      const gesendet = c.antworten;
      try {
        const res = await fetch("/api/ausbildungscheck", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, antworten: gesendet }),
        });
        const j = await res.json().catch(() => ({}));
        if (res.status === 401) throw new Error("Abgemeldet – bitte Seite neu laden und anmelden");
        if (!res.ok) throw new Error(j.error || "Nicht gespeichert");
        setChecks((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], geaendert_am: j.check.geaendert_am } } : prev));
        if (checksRef.current[id]?.antworten === gesendet) {
          try {
            localStorage.removeItem(LOKAL + id);
          } catch {}
        }
      } catch (err) {
        offen.current.add(id);
        fehlerText = err?.message && err.message !== "Failed to fetch" ? err.message : "Keine Verbindung";
      }
    }
    laeuft.current = false;
    if (fehlerText) {
      setSpeicher({ art: "fehler", text: `${fehlerText} · lokal gesichert` });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => speichernJetzt(), 6000);
    } else if (offen.current.size) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => speichernJetzt(), 300);
    } else {
      setSpeicher({ art: "ok", text: `Gespeichert ${uhrzeit()}` });
    }
  }, []);

  const speichernBald = useCallback(
    (ms = 800) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => speichernJetzt(), ms);
    },
    [speichernJetzt]
  );

  /* Antworten ändern: fn bekommt eine Kopie und darf sie direkt verändern */
  const aendern = useCallback(
    (id, fn) => {
      setChecks((prev) => {
        const c = prev[id];
        if (!c) return prev;
        const a = JSON.parse(JSON.stringify(c.antworten));
        fn(a);
        try {
          localStorage.setItem(LOKAL + id, JSON.stringify({ t: Date.now(), antworten: a }));
        } catch {}
        return { ...prev, [id]: { ...c, antworten: a } };
      });
      offen.current.add(id);
      setSpeicher({ art: "laeuft", text: "Ungespeichert …" });
      speichernBald();
    },
    [speichernBald]
  );

  useEffect(() => {
    const warnen = (e) => {
      if (offen.current.size || laeuft.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const wiederOnline = () => offen.current.size && speichernJetzt();
    window.addEventListener("beforeunload", warnen);
    window.addEventListener("online", wiederOnline);
    return () => {
      window.removeEventListener("beforeunload", warnen);
      window.removeEventListener("online", wiederOnline);
    };
  }, [speichernJetzt]);

  /* ---------- Laden ---------- */
  const laden = useCallback(async () => {
    try {
      const res = await fetch("/api/ausbildungscheck", { cache: "no-store" });
      if (res.status === 401) {
        window.location.reload();
        return;
      }
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLadeFehler(j.error || "Die Daten konnten nicht geladen werden.");
        return;
      }
      setLadeFehler("");
      const neu = {};
      for (const c of j.checks) {
        let antworten = vollstaendig(c.antworten);
        const lokal = lokalLesen(c.id);
        if (lokal && lokal.t > Date.parse(c.geaendert_am || 0)) {
          antworten = vollstaendig(lokal.antworten);
          offen.current.add(c.id);
        }
        neu[c.id] = { ...c, antworten };
      }
      setChecks((prev) => {
        // was gerade noch nicht gespeichert ist, behält die lokale Fassung
        for (const id of offen.current) if (prev[id] && neu[id]) neu[id] = { ...neu[id], antworten: prev[id].antworten };
        return neu;
      });
      setBasis({ firmen: j.firmen, einstellungen: j.einstellungen, integrationen: j.integrationen });
      setTermine(Array.isArray(j.termine) ? j.termine : []);
      setTermineHinweis(j.termineHinweis || "");
      if (offen.current.size) speichernBald(300);
    } catch {
      setLadeFehler("Keine Verbindung. Bitte erneut versuchen.");
    }
  }, [speichernBald]);

  useEffect(() => {
    if (route.name === "liste" || route.name === "termine" || route.name === "auswertung" || !basis) laden();
  }, [route.name]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Aktionen ---------- */
  const checkErsetzen = useCallback((c) => {
    setChecks((prev) => ({ ...prev, [c.id]: { ...c, antworten: prev[c.id]?.antworten || vollstaendig(c.antworten) } }));
  }, []);

  async function starten(f) {
    const vorhanden = Object.values(checksRef.current).find((c) => c.firma === f.firma);
    if (vorhanden) {
      geheZu(vorhanden.status === "abgeschlossen" ? `ergebnis/${vorhanden.id}` : `gespraech/${vorhanden.id}/1`);
      return;
    }
    setHinweis("");
    let person = "";
    try {
      person = localStorage.getItem(LETZTE_PERSON) || "";
    } catch {}
    // Gebuchter Termin: Datum und Ansprechperson aus der Buchung übernehmen
    const termin = terminVonFirma.get(f.firma);
    const gebucht = termin?.status === "gebucht";
    const antworten = {
      meta: {
        datum: gebucht ? termin.datum : heute(),
        gefuehrtVon: person || undefined,
        name: (gebucht && termin.name) || f.kontakt || undefined,
      },
    };
    try {
      const res = await fetch("/api/ausbildungscheck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firma: f.firma, antworten }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Das Gespräch konnte nicht angelegt werden.");
      setChecks((prev) => ({ ...prev, [j.check.id]: { ...j.check, antworten: vollstaendig(j.check.antworten) } }));
      geheZu(`gespraech/${j.check.id}/1`);
    } catch (err) {
      setHinweis(err.message === "Failed to fetch" ? "Keine Verbindung. Bitte erneut versuchen." : err.message);
    }
  }

  async function statusSetzen(id, status) {
    if (offen.current.size) await speichernJetzt();
    const res = await fetch("/api/ausbildungscheck", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Nicht gespeichert.");
    checkErsetzen(j.check);
    return j.check;
  }

  async function verwerfen(id) {
    const res = await fetch("/api/ausbildungscheck", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!res.ok) throw new Error("Nicht gelöscht.");
    offen.current.delete(id);
    try {
      localStorage.removeItem(LOKAL + id);
    } catch {}
    setChecks((prev) => {
      const n = { ...prev };
      delete n[id];
      return n;
    });
    geheZu("");
  }

  /* Termin zuordnen, als gebucht markieren oder entfernen */
  async function terminAendern(id, neu) {
    const res = await fetch("/api/ausbildungscheck/termine", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...neu }),
    });
    const j = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error("Abgemeldet – bitte Seite neu laden und anmelden");
    if (!res.ok) throw new Error(j.error || "Nicht gespeichert.");
    setTermine((prev) =>
      j.termin.status === "abgesagt" ? prev.filter((t) => t.id !== id) : prev.map((t) => (t.id === id ? j.termin : t))
    );
  }

  async function abmelden() {
    if (offen.current.size) await speichernJetzt();
    await fetch("/api/vertrieb/logout", { method: "POST" }).catch(() => {});
    window.location.reload();
  }

  const merkePerson = (name) => {
    try {
      if (name) localStorage.setItem(LETZTE_PERSON, name);
    } catch {}
  };

  /* ---------- Ansicht ---------- */
  const terminVonFirma = useMemo(() => termineNachFirma(termine), [termine]);
  const firmaVon = useMemo(() => {
    const m = new Map((basis?.firmen || []).map((f) => [f.firma, f]));
    return (c) => m.get(c?.firma) || { firma: c?.firma, name: c?.firma || "" };
  }, [basis]);

  if (ladeFehler && !basis) {
    return (
      <main className="vc ac">
        <div className="ac-wrap ac-leer">
          <h1>Ausbildungscheck {JAHR}</h1>
          <p className="ac-fehlerbox" role="alert">{ladeFehler}</p>
          <button type="button" className="vc-btn vc-btn--ink" onClick={laden}>Erneut laden</button>
        </div>
      </main>
    );
  }
  if (!basis) {
    return (
      <main className="vc ac">
        <div className="ac-wrap ac-leer"><p>Lade Gespräche …</p></div>
      </main>
    );
  }

  const check = route.id ? checks[route.id] : null;
  if ((route.name === "interview" || route.name === "ergebnis") && !check) {
    return (
      <main className="vc ac">
        <div className="ac-wrap ac-leer">
          <p>Dieses Gespräch gibt es nicht (mehr).</p>
          <button type="button" className="vc-btn vc-btn--ink" onClick={() => geheZu("")}>Zur Übersicht</button>
        </div>
      </main>
    );
  }

  if (route.name === "interview") {
    return (
      <Interview
        check={check}
        firma={firmaVon(check)}
        schritt={route.schritt}
        aendern={(fn) => aendern(check.id, fn)}
        speicher={speicher}
        merkePerson={merkePerson}
        einstellungen={basis.einstellungen}
      />
    );
  }
  if (route.name === "ergebnis") {
    return (
      <Ergebnis
        check={check}
        firma={firmaVon(check)}
        einstellungen={basis.einstellungen}
        integrationen={basis.integrationen}
        aendern={(fn) => aendern(check.id, fn)}
        speicher={speicher}
        statusSetzen={(s) => statusSetzen(check.id, s)}
        verwerfen={() => verwerfen(check.id)}
        checkErsetzen={checkErsetzen}
        speichernJetzt={speichernJetzt}
      />
    );
  }

  return (
    <main className="vc ac">
      <Kopf route={route} abmelden={abmelden} speicher={speicher} anzahlTermine={termine.length} />
      <div className="ac-wrap ac-inhalt">
        {ladeFehler ? <p className="ac-fehlerbox" role="alert">{ladeFehler}</p> : null}
        {route.name === "auswertung" ? (
          <Auswertung checks={Object.values(checks)} firmaVon={firmaVon} einstellungen={basis.einstellungen} />
        ) : route.name === "einstellungen" ? (
          <Einstellungen
            einstellungen={basis.einstellungen}
            integrationen={basis.integrationen}
            gespeichert={(e) => setBasis((b) => ({ ...b, einstellungen: e }))}
          />
        ) : route.name === "termine" ? (
          <Termine
            termine={termine}
            firmen={basis.firmen}
            checks={checks}
            hinweis={hinweis || termineHinweis}
            onStart={starten}
            aendern={terminAendern}
          />
        ) : (
          <Liste
            firmen={basis.firmen}
            checks={checks}
            onStart={starten}
            hinweis={hinweis || termineHinweis}
            terminVon={terminVonFirma}
            ohneZuordnung={termine.filter((t) => !t.firma || !basis.firmen.some((f) => f.firma === t.firma)).length}
          />
        )}
      </div>
    </main>
  );
}

function Kopf({ route, abmelden, speicher, anzahlTermine }) {
  const tabs = [
    ["", "Gespräche", "liste"],
    ["termine", "Termine", "termine", anzahlTermine],
    ["auswertung", "Auswertung", "auswertung"],
    ["einstellungen", "Preise & Regeln", "einstellungen"],
  ];
  return (
    <header className="ac-kopf">
      <div className="ac-wrap">
        <div className="ac-kopf-zeile">
          <div>
            <span className="vc-eyebrow">Intern · Jahresplanungsgespräche</span>
            <h1>Ausbildungscheck {JAHR}</h1>
            <p className="ac-unter">
              Leitfaden in {SCHRITTE.length} Schritten · ca. {GESAMT_MINUTEN} Minuten · am Ende ein Ausbildungsprofil mit höchstens drei Empfehlungen
            </p>
          </div>
          <div className="ac-kopf-aktionen">
            {speicher.text ? <span className={`vc-status vc-status--${speicher.art === "fehler" ? "fehler" : speicher.art === "ok" ? "ok" : "neutral"}`}>{speicher.text}</span> : null}
            <a className="vc-btn vc-btn--navy vc-btn--sm" href="/vertriebscockpit">Vertriebscockpit</a>
            <button type="button" className="vc-btn vc-btn--navy vc-btn--sm vc-btn--nurIcon" onClick={abmelden} title="Abmelden" aria-label="Abmelden">
              {Ic.raus}
            </button>
          </div>
        </div>
        <nav className="ac-tabs" aria-label="Bereiche">
          {tabs.map(([pfad, text, name, zahl]) => (
            <a key={name} href={`#/${pfad}`} className={`ac-tab${route.name === name ? " is-an" : ""}`} aria-current={route.name === name ? "page" : undefined}>
              {text}
              {zahl ? <span className="ac-tab-zahl">{zahl}</span> : null}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

const STATUS_FILTER = [
  ["alle", "Alle"],
  ["termin", "Termin gebucht"],
  ["offen", "Noch offen"],
  ["entwurf", "In Arbeit"],
  ["abgeschlossen", "Abgeschlossen"],
];

function Liste({ firmen, checks, onStart, hinweis, terminVon, ohneZuordnung }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("alle");
  const nachFirma = useMemo(() => new Map(Object.values(checks).map((c) => [c.firma, c])), [checks]);
  const statusVon = (f) => nachFirma.get(f.firma)?.status || "offen";
  const gebuchtVon = (f) => (terminVon.get(f.firma)?.status === "gebucht" ? terminVon.get(f.firma) : null);
  const zaehler = { alle: firmen.length, termin: 0, offen: 0, entwurf: 0, abgeschlossen: 0 };
  for (const f of firmen) {
    zaehler[statusVon(f)]++;
    if (gebuchtVon(f)) zaehler.termin++;
  }

  const suche = q.trim().toLowerCase();
  const sichtbar = firmen
    .filter((f) => filter === "alle" || (filter === "termin" ? Boolean(gebuchtVon(f)) : statusVon(f) === filter))
    .filter((f) => !suche || `${f.name} ${f.ort || ""} ${f.kontakt || ""}`.toLowerCase().includes(suche))
    .sort((a, b) => {
      // in Arbeit zuerst, dann noch offen, dann abgeschlossen;
      // innerhalb davon Partner mit gebuchtem Termin vorn (nächster zuerst)
      const rang = { entwurf: 0, offen: 1, abgeschlossen: 2 };
      const ta = gebuchtVon(a), tb = gebuchtVon(b);
      const termin = ta && tb ? `${ta.datum} ${ta.uhrzeit}`.localeCompare(`${tb.datum} ${tb.uhrzeit}`) : ta ? -1 : tb ? 1 : 0;
      return rang[statusVon(a)] - rang[statusVon(b)] || termin || a.name.localeCompare(b.name, "de");
    });

  return (
    <>
      <div className="ac-listenkopf">
        <label className="ac-suche">
          {Ic.suche}
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Partner suchen …" aria-label="Partner suchen" />
        </label>
        <div className="ac-chips" role="group" aria-label="Nach Status filtern">
          {STATUS_FILTER.map(([id, text]) => (
            <button key={id} type="button" className={`ac-chip${filter === id ? " is-an" : ""}`} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {text} <span className="ac-chip-zahl">{zaehler[id]}</span>
            </button>
          ))}
        </div>
      </div>
      {hinweis ? <p className="ac-fehlerbox" role="alert">{hinweis}</p> : null}
      {ohneZuordnung ? (
        <p className="ac-infobox">
          {Ic.kalender}
          <span>
            {ohneZuordnung === 1 ? "1 Termin von der Website ist" : `${ohneZuordnung} Termine von der Website sind`} noch keinem Partner zugeordnet.{" "}
            <a href="#/termine">Unter „Termine“ zuordnen</a>
          </span>
        </p>
      ) : null}

      {sichtbar.length ? (
        <ul className="ac-liste">
          {sichtbar.map((f) => {
            const c = nachFirma.get(f.firma);
            const st = statusVon(f);
            const fs = c ? fortschritt(c.antworten) : null;
            const meta = c?.antworten?.meta || {};
            const termin = terminVon.get(f.firma);
            return (
              <li key={f.firma}>
                <button type="button" className="ac-zeile" onClick={() => onStart(f)}>
                  <span className="ac-zeile-text">
                    <b>{f.name}</b>
                    <small>
                      {[f.ort, f.kontakt].filter(Boolean).join(" · ") || "Keine Angaben im Bewerbungstool"}
                    </small>
                    {termin ? (
                      <span className={`ac-termin-badge ac-termin-badge--${termin.status}`}>
                        {Ic.kalender}
                        {termin.status === "gebucht" ? "Termin" : "Wunschtermin angefragt"}: {terminKurz(termin)}
                      </span>
                    ) : null}
                  </span>
                  <span className="ac-zeile-info">
                    {c ? (
                      <small>
                        {meta.datum ? new Date(meta.datum).toLocaleDateString("de-DE") : ""}
                        {meta.gefuehrtVon ? ` · ${meta.gefuehrtVon}` : ""}
                      </small>
                    ) : null}
                    <span className={`ac-pill ac-pill--${st}`}>
                      {st === "abgeschlossen" ? "Abgeschlossen" : st === "entwurf" ? `In Arbeit · ${fs.anzahl}/${fs.gesamt}` : "Noch offen"}
                    </span>
                  </span>
                  <span className="ac-zeile-knopf">
                    {st === "abgeschlossen" ? "Ergebnis" : st === "entwurf" ? "Fortsetzen" : "Starten"}
                    {Ic.weiter}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="ac-leerhinweis">
          {!firmen.length
            ? "Im Bewerbungstool stehen noch keine Unternehmen."
            : filter === "termin"
            ? "Noch kein Partner hat über die Website ein Jahresgespräch gebucht."
            : "Keine Partner für diese Auswahl."}
        </p>
      )}
    </>
  );
}
