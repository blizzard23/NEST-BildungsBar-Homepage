"use client";
import { useEffect, useState } from "react";

/* Seite hinter dem Button „Jetzt Termin buchen“ aus dem Warteliste-Hinweis.
   Zeigt den freien Termin und bucht erst nach dem Klick (Mail-Scanner und
   Link-Vorschauen öffnen Links vorab). Gebucht wird mit den Angaben aus dem
   Warteliste-Eintrag, der Gast muss nichts mehr ausfüllen. */

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WOCHENTAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
function datumLang(iso, ersatz) {
  const [j, m, t] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!j || !m || !t) return ersatz || iso || "";
  return `${WOCHENTAGE[new Date(j, m - 1, t).getDay()]}, ${t}. ${MONATE[m - 1]} ${j}`;
}

const KONTAKT = "info@nest-bildungsbar.de";
const TELEFON = "0176 419 334 96";

export default function WartelisteTermin({ id }) {
  // laden | bereit | gebucht | vergeben | fehler
  const [status, setStatus] = useState("laden");
  const [info, setInfo] = useState(null);
  const [fehler, setFehler] = useState("");
  const [busy, setBusy] = useState(false);
  const [ergebnis, setErgebnis] = useState(null);

  useEffect(() => {
    if (!id) { setFehler("Dieser Link ist unvollständig. Bitte öffne ihn direkt aus der E-Mail oder der WhatsApp-Nachricht."); setStatus("fehler"); return; }
    fetch("/api/warteliste/buchen?id=" + encodeURIComponent(id), { cache: "no-store" })
      .then((r) => r.json().catch(() => ({})))
      .then((d) => {
        if (!d.ok) { setFehler(d.error || "Der Termin konnte nicht geladen werden."); setStatus("fehler"); return; }
        setInfo(d);
        setStatus(d.gebucht ? "gebucht" : (d.vorbei || !d.frei) ? "vergeben" : "bereit");
      })
      .catch(() => { setFehler("Keine Verbindung zum Server. Bitte probier es gleich noch einmal."); setStatus("fehler"); });
  }, [id]);

  async function buchen() {
    setBusy(true); setFehler("");
    try {
      const r = await fetch("/api/warteliste/buchen", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      });
      const d = await r.json().catch(() => ({}));
      if (d.ok) { setErgebnis(d); setStatus("gebucht"); return; }
      if (d.vergeben || d.vorbei) { setStatus("vergeben"); return; }
      setFehler(d.error || "Die Buchung hat nicht geklappt.");
    } catch (e) {
      setFehler("Keine Verbindung zum Server. Bitte probier es gleich noch einmal.");
    } finally {
      setBusy(false);
    }
  }

  const andereTermine = info ? "/terminbuchung?standort=" + encodeURIComponent(info.standort) + "#buchen" : "/terminbuchung";

  return (
    <div>
      {/* Kompakter Kopf: Viele kommen per WhatsApp-Button auf dem Handy – der
          Buchungs-Button soll ohne Scrollen sichtbar sein. */}
      <section className="hero" style={{ minHeight: 0, padding: "32px 0 64px" }}>
        <div className="container"><div className="hero-inner"><div className="hero-text">
          <span className="hero-badge">Warteliste</span>
          <h1>Ein Platz ist <em>frei</em></h1>
          <p className="lead" style={{ marginBottom: 0 }}>Ein Klick genügt – deine Angaben von der Warteliste übernehmen wir.</p>
        </div></div></div>
      </section>

      <section className="bb-sec bb-events" style={{ padding: "24px 0 72px" }}>
        <div className="container" style={{ maxWidth: "720px" }}>
          {status === "laden" ? <p className="bb-p">Lädt …</p> : null}

          {status === "fehler" && !info ? (
            <div className="bb-tile bb-events__form">
              <h3 className="bb-h3" style={{ marginBottom: "8px" }}>Das hat leider nicht geklappt</h3>
              <p className="bb-events__err" style={{ marginBottom: "18px" }}>{fehler}</p>
              <p className="bb-small" style={{ marginBottom: "18px" }}>
                Melde dich gern direkt: <a href={"mailto:" + KONTAKT}>{KONTAKT}</a> oder <a href="tel:017641933496">{TELEFON}</a>
              </p>
              <a className="bb-btn bb-btn--light bb-btn--sm" href="/terminbuchung">Zur Terminbuchung</a>
            </div>
          ) : null}

          {info ? (
            <div className="bb-tile bb-events__form">
              <p className="bb-small" style={{ margin: 0 }}>
                {status === "gebucht" ? "Gebucht" : status === "vergeben" ? "Leider vergeben" : (info.vorname ? "Für dich, " + info.vorname : "Freier Termin")}
              </p>
              <h3 className="bb-h3" style={{ margin: "4px 0 4px", textDecoration: status === "vergeben" ? "line-through" : "none" }}>
                {datumLang(info.datum, info.datum_text)}{info.uhrzeit ? " · " + info.uhrzeit : ""}
              </h3>
              <p className="bb-small" style={{ margin: 0 }}>NEST BildungsBar {info.standort}</p>

              {status === "bereit" ? (
                <>
                  {fehler ? <p className="bb-events__err" style={{ marginTop: "18px" }}>{fehler}</p> : null}
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "22px" }}>
                    <button type="button" className="bb-btn bb-btn--ink" onClick={buchen} disabled={busy}>{busy ? "Wird gebucht …" : "Termin verbindlich buchen"}</button>
                    <a className="bb-btn bb-btn--light" href={andereTermine}>Anderen Termin wählen</a>
                  </div>
                  <p className="bb-small" style={{ marginTop: "16px" }}>Wer zuerst bucht, bekommt den Platz. Passt dir der Termin nicht, musst du nichts tun – du bleibst auf der Warteliste.</p>
                </>
              ) : null}

              {status === "gebucht" ? (
                <>
                  <p className="bb-events__ok" style={{ marginTop: "20px" }}>
                    {ergebnis && !ergebnis.schon
                      ? "Geschafft – dein Termin ist gebucht! " + (ergebnis.mailed ? "Die Bestätigung mit allen Infos ist per E-Mail unterwegs." : "Wir melden uns mit allen Infos bei dir.")
                      : "Diesen Termin hast du bereits gebucht. Die Bestätigung findest du in deinen E-Mails."}
                  </p>
                  <p className="bb-small" style={{ marginTop: "12px" }}>Bring gern mit, was du schon vorbereitet hast – zum Beispiel deinen Lebenslauf, Zeugnisse oder Praktikumsbescheinigungen.</p>
                </>
              ) : null}

              {status === "vergeben" ? (
                <>
                  <p className="bb-events__err" style={{ marginTop: "20px" }}>
                    {info.vorbei ? "Dieser Termin kann nicht mehr gebucht werden." : "Schade – jemand war schneller und der Platz ist schon vergeben."}
                    {" "}Du bleibst auf der Warteliste und bekommst beim nächsten freien Platz wieder Bescheid.
                  </p>
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "18px" }}>
                    <a className="bb-btn bb-btn--ink bb-btn--sm" href={andereTermine}>Freie Termine ansehen</a>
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
