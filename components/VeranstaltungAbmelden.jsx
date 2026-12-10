"use client";
import { useEffect, useState } from "react";

/* Abmeldeseite für Veranstaltungen (Link aus Bestätigungs- und Erinnerungsmail).
   Zeigt erst die Anmeldung und meldet erst nach dem Klick ab: Mail-Scanner
   öffnen Links vorab, ein bloßer Aufruf darf also nichts verändern. */

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WOCHENTAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
function datumLang(iso) {
  const [j, m, t] = String(iso || "").split("-").map(Number);
  if (!j || !m || !t) return iso || "";
  return `${WOCHENTAGE[new Date(j, m - 1, t).getDay()]}, ${t}. ${MONATE[m - 1]} ${j}`;
}
function datumZeit(ts) {
  const d = new Date(ts);
  return isNaN(d) ? "" : d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default function VeranstaltungAbmelden({ token }) {
  const [status, setStatus] = useState("laden"); // laden | bereit | erledigt | fehler
  const [info, setInfo] = useState(null);
  const [fehler, setFehler] = useState("");
  const [busy, setBusy] = useState(false);
  const [mailed, setMailed] = useState(false);

  useEffect(() => {
    if (!token) { setFehler("Dieser Abmelde-Link ist unvollständig. Bitte öffnet ihn direkt aus der E-Mail."); setStatus("fehler"); return; }
    fetch("/api/veranstaltung-abmeldung?t=" + encodeURIComponent(token), { cache: "no-store" })
      .then((r) => r.json().catch(() => ({})))
      .then((d) => {
        if (!d.ok) { setFehler(d.error || "Die Anmeldung konnte nicht geladen werden."); setStatus("fehler"); return; }
        setInfo(d);
        setStatus(d.abgemeldet_am ? "erledigt" : "bereit");
      })
      .catch(() => { setFehler("Keine Verbindung zum Server. Bitte versucht es gleich noch einmal."); setStatus("fehler"); });
  }, [token]);

  async function abmelden() {
    setBusy(true); setFehler("");
    try {
      const r = await fetch("/api/veranstaltung-abmeldung", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, quelle: "mail" }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) { setFehler(d.error || "Die Abmeldung hat nicht geklappt."); return; }
      setMailed(!!d.mailed);
      setInfo((i) => ({ ...i, abgemeldet_am: d.abgemeldet_am || new Date().toISOString(), schonVorher: !!d.schon }));
      setStatus("erledigt");
    } catch (e) {
      setFehler("Keine Verbindung zum Server. Bitte versucht es gleich noch einmal.");
    } finally {
      setBusy(false);
    }
  }

  const ev = info && info.veranstaltung;
  const eventLink = ev ? "/veranstaltungen/" + encodeURIComponent(ev.slug || ev.id) : "/veranstaltungen";

  return (
    <div>
      <section className="hero">
        <div className="container"><div className="hero-inner"><div className="hero-text">
          <span className="hero-badge">Veranstaltungen</span>
          <h1>Von der Veranstaltung <em>abmelden</em></h1>
          <p className="lead">Ihr könnt doch nicht dabei sein? Kein Problem – mit einem Klick seid ihr abgemeldet und wir können besser planen.</p>
        </div></div></div>
      </section>

      <section className="bb-sec bb-events">
        <div className="container" style={{ maxWidth: "720px" }}>
          {status === "laden" ? <p className="bb-p">Lädt …</p> : null}

          {status === "fehler" ? (
            <div className="bb-tile bb-events__form">
              <h3 className="bb-h3" style={{ marginBottom: "8px" }}>Das hat leider nicht geklappt</h3>
              <p className="bb-events__err" style={{ marginBottom: "18px" }}>{fehler}</p>
              <p className="bb-small" style={{ marginBottom: "18px" }}>Meldet euch gern direkt bei uns: <a href="mailto:info@nest-bildungsbar.de">info@nest-bildungsbar.de</a></p>
              <a className="bb-btn bb-btn--light bb-btn--sm" href="/veranstaltungen">Alle Veranstaltungen</a>
            </div>
          ) : null}

          {ev && (status === "bereit" || status === "erledigt") ? (
            <div className="bb-tile bb-events__form">
              <p className="bb-small" style={{ margin: 0 }}>{status === "erledigt" ? "Abgemeldet" : "Eure Anmeldung"}</p>
              <h3 className="bb-h3" style={{ margin: "4px 0 4px" }}>{ev.titel}</h3>
              <p className="bb-small" style={{ margin: 0 }}>{datumLang(ev.datum)}{ev.uhrzeit ? " · " + ev.uhrzeit : ""}{ev.ort ? " · " + ev.ort : ""}</p>
              {ev.adresse ? <p className="bb-small" style={{ margin: "2px 0 0" }}>{ev.adresse}</p> : null}
              <p className="bb-small" style={{ margin: "14px 0 0" }}>
                <strong style={{ color: "var(--bb-ink)" }}>{info.firma}</strong> · {info.name} · {info.personen || 1} {(info.personen || 1) === 1 ? "Person" : "Personen"}
              </p>

              {status === "bereit" && info.vorbei ? (
                <p className="bb-events__err" style={{ marginTop: "20px" }}>Die Veranstaltung hat bereits stattgefunden – eine Abmeldung ist nicht mehr nötig.</p>
              ) : null}

              {status === "bereit" && !info.vorbei ? (
                <>
                  {fehler ? <p className="bb-events__err" style={{ marginTop: "18px" }}>{fehler}</p> : null}
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "22px" }}>
                    <button type="button" className="bb-btn bb-btn--ink" onClick={abmelden} disabled={busy}>{busy ? "Wird abgemeldet …" : "Ja, wir melden uns ab"}</button>
                    <a className="bb-btn bb-btn--light" href={eventLink}>Doch dabei – zur Veranstaltung</a>
                  </div>
                </>
              ) : null}

              {status === "erledigt" ? (
                <>
                  <p className="bb-events__ok" style={{ marginTop: "20px" }}>
                    {info.schonVorher || !mailed
                      ? `Ihr seid von dieser Veranstaltung abgemeldet${info.abgemeldet_am ? " (seit " + datumZeit(info.abgemeldet_am) + ")" : ""}.`
                      : "Ihr seid abgemeldet. Wir haben euch eine Bestätigung per E-Mail geschickt."}
                  </p>
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "18px" }}>
                    {!info.vorbei ? <a className="bb-btn bb-btn--light bb-btn--sm" href={eventLink}>Doch wieder anmelden</a> : null}
                    <a className="bb-btn bb-btn--light bb-btn--sm" href="/partner-portal">Zum Partner-Portal</a>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
