"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import {
  SCHULFORMEN, ABSCHLUESSE, JAHRGAENGE, STANDARD_ORTE,
  bereinigt, stadtAusOrt, terminPasst,
} from "@/lib/exploreKriterien";

/* NEST Explore – Termin-Alarm

   Partner wählen Schulform, Abschluss, Jahrgang und Ort. Wird auf
   nest-explore.de ein Termin veröffentlicht, der dazu passt, bekommen sie
   automatisch eine Mail an die Adresse ihres Partner-Zugangs – mit
   Gutscheincode, falls sie noch einen offenen haben. Gespeichert wird in
   `explore_suchprofile` (RLS: jede Firma sieht und ändert nur ihre Zeile),
   verschickt wird auf nest-explore.de (app/api/termin-alarm).

   Für den Admin zeigt der Baustein nur, wie viele Partner den Alarm
   eingeschaltet haben. */

const LEER = { aktiv: true, schulformen: [], abschluesse: [], jahrgaenge: [], orte: [] };

function ausZeile(z) {
  if (!z) return null;
  return {
    aktiv: z.aktiv !== false,
    schulformen: bereinigt(z.schulformen, SCHULFORMEN),
    abschluesse: bereinigt(z.abschluesse, ABSCHLUESSE),
    jahrgaenge: bereinigt(z.jahrgaenge, JAHRGAENGE),
    orte: Array.isArray(z.orte) ? z.orte.filter(Boolean) : [],
  };
}

const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function Auswahl({ titel, unter, liste, werte, onUmschalten }) {
  return (
    <fieldset className="ta-gruppe">
      <legend>{titel}<span>{werte.length ? `${werte.length} gewählt` : "egal"}</span></legend>
      {unter ? <p className="ta-gruppe-unter">{unter}</p> : null}
      <div className="ta-chips">
        {liste.map((o) => {
          const an = werte.includes(o.key);
          return (
            <button
              type="button" key={o.key}
              className={"ta-chip" + (an ? " ta-chip--an" : "")}
              aria-pressed={an} title={o.hinweis || undefined}
              onClick={() => onUmschalten(o.key)}
            >
              {an ? <span aria-hidden="true">✓</span> : null}{o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function TerminAlarm({ session, isAdmin, messeTermine = [], onProfil }) {
  const uid = session?.user?.id;
  const email = session?.user?.email || "";
  const [gespeichert, setGespeichert] = useState(null); // Stand in der Datenbank (null = noch keiner)
  const [form, setForm] = useState(LEER);
  const [geladen, setGeladen] = useState(false);
  const [fehlt, setFehlt] = useState(false);            // Tabelle noch nicht eingerichtet
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [neuOrt, setNeuOrt] = useState("");
  const [adminZahl, setAdminZahl] = useState(null);
  const kartenRef = useRef(null);

  useEffect(() => {
    if (!supabase || !uid) return;
    let aus = false;
    (async () => {
      if (isAdmin) {
        const { count, error } = await supabase
          .from("explore_suchprofile").select("partner_id", { count: "exact", head: true }).eq("aktiv", true);
        if (!aus) { setAdminZahl(error ? null : count || 0); setGeladen(true); }
        return;
      }
      const { data, error } = await supabase
        .from("explore_suchprofile").select("*").eq("partner_id", uid).maybeSingle();
      if (aus) return;
      if (error) { setFehlt(true); setGeladen(true); return; }
      const p = ausZeile(data);
      setGespeichert(p);
      setForm(p || LEER);
      onProfil && onProfil(p && p.aktiv ? p : null);
      setGeladen(true);
    })();
    return () => { aus = true; };
  }, [uid, isAdmin]); // eslint-disable-line

  // Link aus der Alarm-Mail (…/partner-portal#termin-alarm): hierher scrollen,
  // sobald der Baustein geladen ist.
  useEffect(() => {
    if (!geladen || typeof window === "undefined" || window.location.hash !== "#termin-alarm") return;
    const t = setTimeout(() => kartenRef.current && kartenRef.current.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    return () => clearTimeout(t);
  }, [geladen]);

  // Orte zur Auswahl: BildungsBar-Standorte, Orte der kommenden Termine und
  // alles, was schon im Profil steht.
  const orteAuswahl = useMemo(() => {
    const alle = [...STANDARD_ORTE, ...messeTermine.map((m) => stadtAusOrt(m.ort)), ...form.orte];
    const gesehen = new Set();
    return alle.filter((o) => {
      const k = String(o || "").trim().toLowerCase();
      if (!k || gesehen.has(k)) return false;
      gesehen.add(k); return true;
    });
  }, [messeTermine, form.orte]);

  const passend = useMemo(() => messeTermine.filter((m) => terminPasst(form, m)), [messeTermine, form]);
  const ohneZielgruppe = messeTermine.filter((m) => !m.zielgruppe_vollstaendig).length;
  const geaendert = !gleich(form, gespeichert || LEER) || !gespeichert;

  function umschalten(feld, liste) {
    return (key) => {
      setMsg("");
      setForm((f) => {
        const s = new Set(f[feld]);
        if (s.has(key)) s.delete(key); else s.add(key);
        return { ...f, [feld]: bereinigt([...s], liste) };
      });
    };
  }
  function ortUmschalten(ort) {
    setMsg("");
    setForm((f) => {
      const k = ort.toLowerCase();
      const drin = f.orte.some((o) => o.toLowerCase() === k);
      return { ...f, orte: drin ? f.orte.filter((o) => o.toLowerCase() !== k) : [...f.orte, ort] };
    });
  }
  function ortHinzufuegen(e) {
    e && e.preventDefault();
    const ort = neuOrt.replace(/\s+/g, " ").trim().slice(0, 60);
    if (!ort) return;
    if (!form.orte.some((o) => o.toLowerCase() === ort.toLowerCase())) {
      if (form.orte.length >= 20) { setMsg("Höchstens 20 Orte."); return; }
      setForm((f) => ({ ...f, orte: [...f.orte, ort] }));
    }
    setNeuOrt(""); setMsg("");
  }

  async function speichern(aktiv) {
    if (busy) return;
    setBusy(true); setMsg("");
    const werte = { ...form, aktiv };
    const { error } = await supabase.from("explore_suchprofile").upsert({
      partner_id: uid,
      aktiv: werte.aktiv,
      schulformen: werte.schulformen,
      abschluesse: werte.abschluesse,
      jahrgaenge: werte.jahrgaenge,
      orte: werte.orte,
    }, { onConflict: "partner_id" });
    setBusy(false);
    if (error) { setMsg("Speichern hat nicht geklappt: " + (error.message || "bitte später noch einmal versuchen.")); return; }
    setGespeichert(werte); setForm(werte);
    onProfil && onProfil(werte.aktiv ? werte : null);
    setMsg(werte.aktiv ? "Gespeichert ✅ Ihr bekommt ab jetzt eine Mail, sobald ein passender Termin veröffentlicht wird." : "Termin-Alarm ausgeschaltet.");
  }

  if (!geladen) return null;

  if (isAdmin) {
    return (
      <div className="card ta-karte" id="termin-alarm" ref={kartenRef}>
        <div className="ta-kopf">
          <div>
            <h4>Termin-Alarm der Partner</h4>
            <p className="ta-unter">
              {adminZahl == null
                ? "Noch nicht eingerichtet (Supabase-Migration explore_termin_alarm)."
                : `${adminZahl} Partner ${adminZahl === 1 ? "hat" : "haben"} den Termin-Alarm eingeschaltet.`}{" "}
              Die Mails gehen automatisch raus, wenn auf nest-explore.de/admin ein Termin mit Schulform, Abschluss und
              Jahrgang gespeichert wird – mit Gutscheincode, falls der Partner noch einen offenen hat.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (fehlt) {
    return (
      <div className="card ta-karte" id="termin-alarm" ref={kartenRef}>
        <h4>Termin-Alarm</h4>
        <p className="ta-unter">Der Termin-Alarm wird gerade eingerichtet und steht hier in Kürze zur Verfügung.</p>
      </div>
    );
  }

  const aktivGespeichert = gespeichert && gespeichert.aktiv;

  return (
    <div className="card ta-karte" id="termin-alarm" ref={kartenRef}>
      <div className="ta-kopf">
        <div>
          <h4>
            Termin-Alarm per E-Mail
            <span className={"ta-status" + (aktivGespeichert ? " ta-status--an" : "")}>{aktivGespeichert ? "eingeschaltet" : "aus"}</span>
          </h4>
          <p className="ta-unter">
            Legt fest, welche Schulklassen ihr kennenlernen wollt. Sobald ein neuer NEST-Explore-Termin veröffentlicht wird,
            der dazu passt, bekommt ihr eine Mail an <strong>{email}</strong> – mit eurem Gutscheincode, falls ihr noch einen
            offenen habt. Nichts gewählt heißt: egal.
          </p>
        </div>
      </div>

      <Auswahl titel="Schulform" liste={SCHULFORMEN} werte={form.schulformen} onUmschalten={umschalten("schulformen", SCHULFORMEN)} />
      <Auswahl titel="Abschluss" unter="Welchen Abschluss machen die Schüler:innen?" liste={ABSCHLUESSE} werte={form.abschluesse} onUmschalten={umschalten("abschluesse", ABSCHLUESSE)} />
      <Auswahl titel="Jahrgang" liste={JAHRGAENGE} werte={form.jahrgaenge} onUmschalten={umschalten("jahrgaenge", JAHRGAENGE)} />

      <fieldset className="ta-gruppe">
        <legend>Ort<span>{form.orte.length ? `${form.orte.length} gewählt` : "egal"}</span></legend>
        <p className="ta-gruppe-unter">„Wuppertal“ umfasst auch Stadtteile wie Wuppertal-Barmen.</p>
        <div className="ta-chips">
          {orteAuswahl.map((o) => {
            const an = form.orte.some((x) => x.toLowerCase() === o.toLowerCase());
            return (
              <button type="button" key={o} className={"ta-chip" + (an ? " ta-chip--an" : "")} aria-pressed={an} onClick={() => ortUmschalten(o)}>
                {an ? <span aria-hidden="true">✓</span> : null}{o}
              </button>
            );
          })}
        </div>
        <div className="ta-ort-neu">
          <input
            type="text" value={neuOrt} maxLength={60} placeholder="Weiteren Ort hinzufügen, z. B. Velbert"
            onChange={(e) => setNeuOrt(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") ortHinzufuegen(e); }}
            aria-label="Weiteren Ort hinzufügen"
          />
          <button type="button" className="btn btn-outline" onClick={ortHinzufuegen} disabled={!neuOrt.trim()}>Hinzufügen</button>
        </div>
      </fieldset>

      <div className="ta-fuss">
        <p className="ta-treffer">
          {messeTermine.length
            ? <>Von den {messeTermine.length} kommenden Terminen {passend.length === 1 ? "passt" : "passen"} aktuell <strong>{passend.length}</strong> zu euren Kriterien{ohneZielgruppe ? ` (${ohneZielgruppe} ${ohneZielgruppe === 1 ? "Termin hat" : "Termine haben"} noch keine Angaben zur Zielgruppe)` : ""}.</>
            : "Aktuell sind keine Termine eingetragen – ihr hört von uns, sobald ein passender dazukommt."}
        </p>
        <div className="ta-knoepfe">
          {aktivGespeichert ? (
            <>
              <button type="button" className="btn btn-primary" disabled={busy || !geaendert} onClick={() => speichern(true)}>
                {busy ? "Speichert …" : geaendert ? "Änderungen speichern" : "Gespeichert"}
              </button>
              <button type="button" className="btn btn-outline" disabled={busy} onClick={() => speichern(false)}>Ausschalten</button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => speichern(true)}>
              {busy ? "Speichert …" : "Termin-Alarm einschalten"}
            </button>
          )}
        </div>
        {msg ? <p className="ta-msg" role="status">{msg}</p> : null}
      </div>
    </div>
  );
}
