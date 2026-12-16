"use client";
import { useEffect, useState } from "react";

/* Von der Warteliste austragen (Link aus den Warteliste-Mails). Erst nach
   dem Klick, weil Mail-Scanner Links vorab öffnen. */

function aufzaehlung(l) {
  const a = (l || []).filter(Boolean);
  return a.length > 1 ? a.slice(0, -1).join(", ") + " und " + a[a.length - 1] : (a[0] || "");
}

const STATUS_TEXT = {
  gebucht: "Du hast inzwischen einen Termin gebucht, deshalb stehst du nicht mehr auf der Warteliste.",
  abgemeldet: "Du bist von der Warteliste ausgetragen.",
  abgelaufen: "Dein Eintrag auf der Warteliste ist abgelaufen.",
};

export default function WartelisteAbmelden({ token }) {
  const [status, setStatus] = useState("laden"); // laden | bereit | erledigt | fehler
  const [info, setInfo] = useState(null);
  const [fehler, setFehler] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) { setFehler("Dieser Link ist unvollständig. Bitte öffne ihn direkt aus der E-Mail."); setStatus("fehler"); return; }
    fetch("/api/warteliste/abmelden?t=" + encodeURIComponent(token), { cache: "no-store" })
      .then((r) => r.json().catch(() => ({})))
      .then((d) => {
        if (!d.ok) { setFehler(d.error || "Der Eintrag konnte nicht geladen werden."); setStatus("fehler"); return; }
        setInfo(d);
        setStatus(d.status === "aktiv" ? "bereit" : "erledigt");
      })
      .catch(() => { setFehler("Keine Verbindung zum Server. Bitte probier es gleich noch einmal."); setStatus("fehler"); });
  }, [token]);

  async function austragen() {
    setBusy(true); setFehler("");
    try {
      const r = await fetch("/api/warteliste/abmelden", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) { setFehler(d.error || "Das Austragen hat nicht geklappt."); return; }
      setInfo((i) => ({ ...i, ...d }));
      setStatus("erledigt");
    } catch (e) {
      setFehler("Keine Verbindung zum Server. Bitte probier es gleich noch einmal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <section className="hero" style={{ minHeight: 0, padding: "32px 0 64px" }}>
        <div className="container"><div className="hero-inner"><div className="hero-text">
          <span className="hero-badge">Warteliste</span>
          <h1>Von der Warteliste <em>austragen</em></h1>
          <p className="lead" style={{ marginBottom: 0 }}>Du brauchst keinen Termin mehr? Dann trag dich hier mit einem Klick aus.</p>
        </div></div></div>
      </section>

      <section className="bb-sec bb-events" style={{ padding: "24px 0 72px" }}>
        <div className="container" style={{ maxWidth: "720px" }}>
          {status === "laden" ? <p className="bb-p">Lädt …</p> : null}

          {status === "fehler" ? (
            <div className="bb-tile bb-events__form">
              <h3 className="bb-h3" style={{ marginBottom: "8px" }}>Das hat leider nicht geklappt</h3>
              <p className="bb-events__err" style={{ marginBottom: "18px" }}>{fehler}</p>
              <a className="bb-btn bb-btn--light bb-btn--sm" href="/terminbuchung">Zur Terminbuchung</a>
            </div>
          ) : null}

          {info && (status === "bereit" || status === "erledigt") ? (
            <div className="bb-tile bb-events__form">
              <p className="bb-small" style={{ margin: 0 }}>{info.vorname ? "Deine Warteliste, " + info.vorname : "Deine Warteliste"}</p>
              <h3 className="bb-h3" style={{ margin: "4px 0 4px" }}>NEST BildungsBar {aufzaehlung(info.standorte)}</h3>

              {status === "bereit" ? (
                <>
                  {fehler ? <p className="bb-events__err" style={{ marginTop: "18px" }}>{fehler}</p> : null}
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "22px" }}>
                    <button type="button" className="bb-btn bb-btn--ink" onClick={austragen} disabled={busy}>{busy ? "Wird ausgetragen …" : "Ja, austragen"}</button>
                    <a className="bb-btn bb-btn--light" href="/">Doch nicht</a>
                  </div>
                </>
              ) : null}

              {status === "erledigt" ? (
                <>
                  <p className="bb-events__ok" style={{ marginTop: "20px" }}>
                    {STATUS_TEXT[info.status] || STATUS_TEXT.abgemeldet} Du bekommst keine Hinweise auf freie Plätze mehr.
                  </p>
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "18px" }}>
                    <a className="bb-btn bb-btn--ink bb-btn--sm" href="/terminbuchung">Termin buchen</a>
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
