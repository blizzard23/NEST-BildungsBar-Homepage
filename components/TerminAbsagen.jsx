"use client";
import { useEffect, useState } from "react";

/* Absageseite für Beratungstermine (Link aus den Mails und der
   WhatsApp-Erinnerung). Zeigt erst den Termin und sagt erst nach dem Klick
   ab: Mail-Scanner und Link-Vorschauen öffnen Links vorab, ein bloßer
   Aufruf darf also nichts verändern. */

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WOCHENTAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
function datumLang(iso, ersatz) {
  const [j, m, t] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!j || !m || !t) return ersatz || iso || "";
  return `${WOCHENTAGE[new Date(j, m - 1, t).getDay()]}, ${t}. ${MONATE[m - 1]} ${j}`;
}
function datumZeit(ts) {
  const d = new Date(ts);
  return isNaN(d) ? "" : d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const KONTAKT = "info@nest-bildungsbar.de";
const TELEFON = "0176 419 334 96";

export default function TerminAbsagen({ token }) {
  const [status, setStatus] = useState("laden"); // laden | bereit | erledigt | fehler
  const [info, setInfo] = useState(null);
  const [fehler, setFehler] = useState("");
  const [busy, setBusy] = useState(false);
  const [mailed, setMailed] = useState(false);

  useEffect(() => {
    if (!token) { setFehler("Dieser Link ist unvollständig. Bitte öffne ihn direkt aus der E-Mail oder der WhatsApp-Nachricht."); setStatus("fehler"); return; }
    fetch("/api/termin-absage?t=" + encodeURIComponent(token), { cache: "no-store" })
      .then((r) => r.json().catch(() => ({})))
      .then((d) => {
        if (!d.ok) { setFehler(d.error || "Der Termin konnte nicht geladen werden."); setStatus("fehler"); return; }
        setInfo(d);
        setStatus(d.abgesagt_am ? "erledigt" : "bereit");
      })
      .catch(() => { setFehler("Keine Verbindung zum Server. Bitte probier es gleich noch einmal."); setStatus("fehler"); });
  }, [token]);

  async function absagen() {
    setBusy(true); setFehler("");
    try {
      const r = await fetch("/api/termin-absage", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) { setFehler(d.error || "Die Absage hat nicht geklappt."); return; }
      setMailed(!!d.mailed);
      setInfo((i) => ({ ...i, abgesagt_am: d.abgesagt_am || new Date().toISOString(), schonVorher: !!d.schon }));
      setStatus("erledigt");
    } catch (e) {
      setFehler("Keine Verbindung zum Server. Bitte probier es gleich noch einmal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {/* Kompakter Kopf: Viele kommen per WhatsApp-Button auf dem Handy – der
          Absage-Button soll ohne Scrollen sichtbar sein. */}
      <section className="hero" style={{ minHeight: 0, padding: "32px 0 64px" }}>
        <div className="container"><div className="hero-inner"><div className="hero-text">
          <span className="hero-badge">Terminbuchung</span>
          <h1>Termin <em>absagen</em></h1>
          <p className="lead" style={{ marginBottom: 0 }}>Kein Problem – mit einem Klick ist der Platz frei für jemand anderen.</p>
        </div></div></div>
      </section>

      <section className="bb-sec bb-events" style={{ padding: "24px 0 72px" }}>
        <div className="container" style={{ maxWidth: "720px" }}>
          {status === "laden" ? <p className="bb-p">Lädt …</p> : null}

          {status === "fehler" ? (
            <div className="bb-tile bb-events__form">
              <h3 className="bb-h3" style={{ marginBottom: "8px" }}>Das hat leider nicht geklappt</h3>
              <p className="bb-events__err" style={{ marginBottom: "18px" }}>{fehler}</p>
              <p className="bb-small" style={{ marginBottom: "18px" }}>
                Sag uns gern direkt Bescheid: <a href={"mailto:" + KONTAKT}>{KONTAKT}</a> oder <a href="tel:017641933496">{TELEFON}</a>
              </p>
              <a className="bb-btn bb-btn--light bb-btn--sm" href="/terminbuchung">Zur Terminbuchung</a>
            </div>
          ) : null}

          {info && (status === "bereit" || status === "erledigt") ? (
            <div className="bb-tile bb-events__form">
              <p className="bb-small" style={{ margin: 0 }}>{status === "erledigt" ? "Abgesagt" : (info.vorname ? "Dein Termin, " + info.vorname : "Dein Termin")}</p>
              <h3 className="bb-h3" style={{ margin: "4px 0 4px", textDecoration: status === "erledigt" ? "line-through" : "none" }}>
                {datumLang(info.datum, info.datum_text)}{info.uhrzeit ? " · " + info.uhrzeit : ""}
              </h3>
              <p className="bb-small" style={{ margin: 0 }}>NEST BildungsBar {info.standort}</p>

              {status === "bereit" && info.vorbei ? (
                <p className="bb-events__err" style={{ marginTop: "20px" }}>Dieser Termin liegt bereits in der Vergangenheit – eine Absage ist nicht mehr nötig.</p>
              ) : null}

              {status === "bereit" && !info.vorbei ? (
                <>
                  {fehler ? <p className="bb-events__err" style={{ marginTop: "18px" }}>{fehler}</p> : null}
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "22px" }}>
                    <button type="button" className="bb-btn bb-btn--ink" onClick={absagen} disabled={busy}>{busy ? "Wird abgesagt …" : "Ja, Termin absagen"}</button>
                    <a className="bb-btn bb-btn--light" href="/">Doch nicht – ich komme</a>
                  </div>
                </>
              ) : null}

              {status === "erledigt" ? (
                <>
                  <p className="bb-events__ok" style={{ marginTop: "20px" }}>
                    {info.schonVorher || !mailed
                      ? `Dein Termin ist abgesagt${info.abgesagt_am ? " (seit " + datumZeit(info.abgesagt_am) + ")" : ""}. Danke, dass du Bescheid gegeben hast!`
                      : "Dein Termin ist abgesagt. Wir haben dir eine Bestätigung per E-Mail geschickt. Danke, dass du Bescheid gegeben hast!"}
                  </p>
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "18px" }}>
                    <a className="bb-btn bb-btn--ink bb-btn--sm" href="/terminbuchung">Neuen Termin buchen</a>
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
