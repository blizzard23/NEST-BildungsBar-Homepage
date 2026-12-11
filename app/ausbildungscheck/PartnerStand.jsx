"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { INTERESSE, JAHR, PORTAL_STATUS, partnerSchnappschuss } from "@/lib/ausbildungscheck";
import { Chips, Ic, Notiz } from "./Bausteine";

/* Rückblick: Was lief 2026 mit NEST? NESTplay-Spiele und Partner-Portal werden
   beim Öffnen automatisch abgefragt (/api/ausbildungscheck/partner). Daraus
   entstehen Gesprächsimpulse; der Stand wird mit dem Gespräch gespeichert,
   damit Zusammenfassung und HubSpot-Notiz ihn enthalten. */

const SPIELE_KURZ = 6;
const PORTAL_ALT_TAGE = 120;

const datum = (iso) => (iso ? new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
const uhrzeit = (iso) => (iso ? new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "");
const zahl = (n) => Number(n || 0).toLocaleString("de-DE");
const mehrzahl = (n, eins, viele) => `${zahl(n)} ${n === 1 ? eins : viele}`;
const tageHer = (iso) => (iso ? (Date.now() - new Date(iso).getTime()) / 86400000 : Infinity);

export default function PartnerStand({ firma, a, setze, abgeschlossen }) {
  const [stand, setStand] = useState(null);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState("");
  const aktuell = useRef(a.partner);
  aktuell.current = a.partner;

  const laden = useCallback(async () => {
    setLaedt(true);
    setFehler("");
    try {
      const res = await fetch(`/api/ausbildungscheck/partner?firma=${encodeURIComponent(firma.firma)}`, { cache: "no-store" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 401 ? "Die Anmeldung ist abgelaufen. Bitte die Seite neu laden." : j.error || "Abfrage fehlgeschlagen.");
      setStand(j);
    } catch (err) {
      setFehler(err.message || "Abfrage fehlgeschlagen.");
    } finally {
      setLaedt(false);
    }
  }, [firma.firma]);

  useEffect(() => {
    laden();
  }, [laden]);

  // Neuen Stand mit dem Gespräch speichern, aber nur bei Änderungen
  // und nicht mehr nach dem Abschluss
  useEffect(() => {
    if (abgeschlossen) return;
    const snap = partnerSchnappschuss(stand);
    if (!snap) return;
    // Ist ein Teil gerade nicht erreichbar, bleibt sein letzter Stand erhalten
    const neu = { ...(aktuell.current || {}), ...snap };
    const ohneZeit = ({ abgerufen, ...rest } = {}) => JSON.stringify(Object.entries(rest).sort());
    if (ohneZeit(neu) !== ohneZeit(aktuell.current || {})) setze(["partner"], neu);
  }, [stand, abgeschlossen, setze]);

  const np = stand?.nestplay;
  const po = stand?.portal;
  const impulse = stand ? gespraechsImpulse(np, po) : [];

  return (
    <section className="ac-karte ac-partner" aria-busy={laedt}>
      <div className="ac-karte-kopfzeile">
        <div>
          <h3 className="ac-karte-titel">Eure NEST-Partnerschaft bisher</h3>
          <p className="ac-legende">
            {laedt
              ? "Wird gerade aus NESTplay und dem Partner-Portal abgefragt …"
              : stand
                ? `Automatisch abgefragt um ${uhrzeit(stand.abgerufen)} Uhr`
                : "Noch nicht abgefragt"}
          </p>
        </div>
        <button type="button" className="vc-btn vc-btn--rand vc-btn--sm ac-partner-neu" onClick={laden} disabled={laedt}>
          {Ic.neu}
          Neu abfragen
        </button>
      </div>

      {fehler ? <p className="ac-fehlerbox" role="alert">{fehler}</p> : null}

      <div className="ac-partner-raster">
        <NestplayBlock np={np} laedt={laedt && !stand} />
        <PortalBlock po={po} laedt={laedt && !stand} />
      </div>

      {impulse.length ? (
        <div className="ac-impulse">
          <span className="ac-impulse-titel">Im Gespräch ansprechen</span>
          <ul>
            {impulse.map((x) => (
              <li key={x.id} className={x.intern ? "is-intern" : undefined}>
                {x.intern ? <b>Nach dem Gespräch: </b> : null}
                {x.text}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="ac-unterfrage">
        <span className="ac-unterfrage-text">Wollt ihr {JAHR} ein neues NESTplay-Spiel erstellen oder eines überarbeiten?</span>
        <Chips optionen={INTERESSE} wert={a.flags?.nestplayWunsch} onWahl={(v) => setze(["flags", "nestplayWunsch"], v)} label={`NESTplay-Spiel ${JAHR}`} />
      </div>
      <Notiz wert={a.notizen?.partner} onWert={(v) => setze(["notizen", "partner"], v)} platzhalter="Notiz zu NESTplay und Partner-Portal …" />
    </section>
  );
}

/* ---------- NESTplay ---------- */
function NestplayBlock({ np, laedt }) {
  const [alle, setAlle] = useState(false);
  let inhalt;
  if (laedt) inhalt = <p className="ac-partner-leer">Lade Spiele …</p>;
  else if (!np) inhalt = null;
  else if (np.fehler) inhalt = <p className="ac-partner-leer">NESTplay ist gerade nicht erreichbar. Später „Neu abfragen“.</p>;
  else if (!np.eingerichtet) inhalt = <p className="ac-partner-leer">Die Verbindung zu NESTplay ist auf dieser Seite nicht eingerichtet.</p>;
  else {
    const sichtbar = alle ? np.spiele : np.spiele.slice(0, SPIELE_KURZ);
    inhalt = (
      <>
        <div className="ac-partner-zahl">
          <b>{zahl(np.live)}</b>
          <span>
            {np.live === 1 ? "Spiel online" : "Spiele online"}
            {np.entwuerfe ? ` · ${mehrzahl(np.entwuerfe, "Entwurf", "Entwürfe")}` : ""}
          </span>
        </div>
        {np.spiele.length ? (
          <p className="ac-partner-zeile">
            {np.runden
              ? <>Gespielt: <b>{mehrzahl(np.runden, "Runde", "Runden")}</b> mit <b>{zahl(np.spieler)} Mitspielenden</b>, zuletzt am {datum(np.zuletzt)}</>
              : "Noch keine Runde mit Mitspielenden."}
          </p>
        ) : null}
        <p className="ac-partner-zeile">
          Kundenkonto auf NESTplay:{" "}
          {np.konten.length ? (
            <b>
              ja{np.konten.length > 1 ? `, ${np.konten.length} Konten` : ""}
              {np.konten.some((k) => k.name) ? ` (${np.konten.map((k) => k.name).filter(Boolean).join(", ")})` : ""}
            </b>
          ) : (
            <b className="ac-partner-nein">nein</b>
          )}
        </p>
        {np.spiele.length ? (
          <ul className="ac-spiele">
            {sichtbar.map((g) => (
              <li key={g.id}>
                <div className="ac-spiel-text">
                  <span className="ac-spiel-name">{g.name}</span>
                  <span className="ac-spiel-info">
                    {[g.kategorie, g.runden ? mehrzahl(g.runden, "Runde", "Runden") : g.live ? "noch nicht gespielt" : ""].filter(Boolean).join(" · ")}
                  </span>
                </div>
                <span className={`ac-pill ${g.live ? "ac-pill--abgeschlossen" : "ac-pill--entwurf"}`}>{g.live ? "online" : "Entwurf"}</span>
                {g.live ? (
                  <a className="ac-spiel-link" href={g.link} target="_blank" rel="noopener" aria-label={`„${g.name}“ auf NESTplay öffnen`}>
                    {Ic.extern}
                  </a>
                ) : (
                  <span className="ac-spiel-link" aria-hidden="true" />
                )}
              </li>
            ))}
          </ul>
        ) : null}
        {np.spiele.length > SPIELE_KURZ ? (
          <button type="button" className="ac-mehr" onClick={() => setAlle(!alle)} aria-expanded={alle}>
            {alle ? "Weniger zeigen" : `Alle ${np.spiele.length} Spiele zeigen`}
          </button>
        ) : null}
      </>
    );
  }
  return (
    <div className="ac-partner-block">
      <h4>NESTplay</h4>
      {inhalt}
    </div>
  );
}

/* ---------- Partner-Portal ---------- */
const PORTAL_PILL = { registriert: "ok", pruefen: "warn", unzugeordnet: "warn", nicht: "aus" };

function PortalBlock({ po, laedt }) {
  let inhalt;
  if (laedt) inhalt = <p className="ac-partner-leer">Lade Logins …</p>;
  else if (!po) inhalt = null;
  else if (po.fehler) inhalt = <p className="ac-partner-leer">Das Partner-Portal konnte gerade nicht abgefragt werden.</p>;
  else {
    inhalt = (
      <>
        <span className={`ac-portal-status ac-portal-status--${PORTAL_PILL[po.status]}`}>{PORTAL_STATUS[po.status]}</span>
        {po.logins.length ? (
          <ul className="ac-logins">
            {po.logins.map((p) => (
              <li key={p.email}>
                <span className="ac-login-mail">{p.email}</span>
                <span className="ac-login-info">
                  {p.zuletzt ? `zuletzt angemeldet am ${datum(p.zuletzt)}` : "noch nie angemeldet"}
                  {!p.bestaetigt ? " · E-Mail nicht bestätigt" : ""}
                  {!p.geprueft ? " · wartet auf Freigabe" : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {po.unzugeordnet.length ? (
          <ul className="ac-logins">
            {po.unzugeordnet.map((p) => (
              <li key={p.email}>
                <span className="ac-login-mail">{p.email}</span>
                <span className="ac-login-info">
                  registriert am {datum(p.seit)} als „{p.firma}“, noch keinem Partner zugeordnet
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="ac-partner-zeile">
          {po.partner
            ? <>Als Partnerunternehmen angelegt: <b>{po.partner.name}</b>{po.partner.aktiv ? "" : " (inaktiv)"}</>
            : "Im Portal nicht als Partnerunternehmen angelegt (kein Kooperationsbeitrag im Vertriebscockpit)."}
        </p>
        <a className="ac-partner-portal-link" href="/partner-portal" target="_blank" rel="noopener">
          Partner-Portal öffnen {Ic.extern}
        </a>
      </>
    );
  }
  return (
    <div className="ac-partner-block">
      <h4>Partner-Portal</h4>
      {inhalt}
    </div>
  );
}

/* ---------- Was im Gespräch ansprechen? ---------- */
function gespraechsImpulse(np, po) {
  const out = [];
  if (np?.eingerichtet && !np.fehler) {
    // Spitzenreiter nur nennen, wenn ein Spiel klar öfter lief als die anderen
    const [erstes, zweites] = [...np.spiele].filter((g) => g.runden).sort((x, y) => y.runden - x.runden);
    const top = erstes && (!zweites || erstes.runden > zweites.runden) ? erstes : null;
    if (!np.konten.length && !np.spiele.length) {
      out.push({ id: "np-neu", text: "Noch kein NESTplay-Konto: Ein eigenes Quiz ist in der Partnerschaft enthalten. Anbieten, das erste Spiel gemeinsam zu erstellen." });
    } else if (!np.live && np.entwuerfe) {
      out.push({ id: "np-entwurf", text: `${mehrzahl(np.entwuerfe, "Entwurf liegt", "Entwürfe liegen")} auf NESTplay, aber noch kein Spiel ist online: Gemeinsam fertigstellen und freischalten?` });
    } else if (!np.live) {
      out.push({ id: "np-leer", text: "NESTplay-Konto vorhanden, aber noch kein Spiel: Ein erstes Quiz gemeinsam erstellen?" });
    } else if (!np.runden) {
      out.push({ id: "np-ungespielt", text: "Die Spiele sind online, wurden aber noch nicht gespielt: Fragen, wo sie eingesetzt werden können (Schulbesuche, Messe, Social Media), und den Link mitgeben." });
    } else {
      out.push({
        id: "np-lauf",
        text: `Eure Spiele wurden in ${mehrzahl(np.runden, "Runde", "Runden")} von ${zahl(np.spieler)} Mitspielenden gespielt${top ? `, am häufigsten „${top.name}“ (${mehrzahl(top.runden, "Runde", "Runden")})` : ""}. Guter Einstieg in den Rückblick: Was davon habt ihr mitbekommen?`,
      });
    }
    if (np.live && np.entwuerfe) {
      out.push({ id: "np-rest", text: `Dazu ${mehrzahl(np.entwuerfe, "Entwurf", "Entwürfe")}: Fertigstellen oder löschen?` });
    }
  }
  if (po && !po.fehler) {
    if (po.status === "nicht") {
      out.push({
        id: "po-neu",
        text: `Noch nicht im Partner-Portal registriert: Registrierung unter nest-bildungsbar.de/partner-portal zeigen. Dort veröffentlicht ihr Ausbildungsplätze in der Berufswelt${po.partner ? ", bucht NEST-Explore-Termine mit euren Jahresgutscheinen" : ""} und seht Spiele, Workshops und Veranstaltungen.`,
      });
    }
    if (po.status === "registriert" && tageHer(po.zuletzt) > PORTAL_ALT_TAGE) {
      out.push({
        id: "po-alt",
        text: po.zuletzt
          ? `Zuletzt am ${datum(po.zuletzt)} im Partner-Portal angemeldet: Kurz zeigen, was es dort inzwischen gibt.`
          : "Im Partner-Portal registriert, aber noch nie angemeldet: Kurz zeigen, wie der Login klappt und was es dort gibt.",
      });
    }
    for (const p of po.unzugeordnet) {
      out.push({ id: `po-zu-${p.email}`, intern: true, text: `${p.email} im Partner-Portal (Admin-Bereich) diesem Partner zuordnen.` });
    }
    for (const p of po.logins.filter((x) => !x.geprueft)) {
      out.push({ id: `po-frei-${p.email}`, intern: true, text: `Login von ${p.email} im Partner-Portal freigeben.` });
    }
  }
  return out;
}
