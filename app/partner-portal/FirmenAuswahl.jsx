"use client";
import { useMemo, useState } from "react";
import { firmenSchluessel } from "@/lib/firmenName";

/* Firmenname mit Vorschlägen – bei der Registrierung, im Konto-Bereich und
   bei der Buchung des Jahresgesprächs (/jahresgespraech).

   Vorschläge kommen aus zwei Listen:
   - NEST-Partnerunternehmen (partner_firmen_vorschlaege(), Name wie auf
     NESTplay); wer einen davon wählt, wird dem Partner zugeordnet und
     bekommt die Jahresgutscheine seiner Kooperation.
   - Unternehmen mit Live-Spielen auf NESTplay (für die Spiele im Portal).

   Die Liste erscheint erst, sobald ein Buchstabe eingegeben ist. Treffer am
   Namensanfang stehen vorn, dann Treffer am Wortanfang, dann der Rest.
   Pfeiltasten und Enter wählen aus, Escape schließt die Liste.
   Ein Vorschlag kann weitere Namen haben (alias), unter denen er ebenfalls
   gefunden wird, z. B. die Kurzform aus dem Bewerbungstool. */

export { firmenSchluessel };

function rang(name, q, qKompakt) {
  const n = name.toLowerCase();
  if (n.startsWith(q)) return 0;
  if (n.split(/[\s\-–/&.,()]+/).some((w) => w.startsWith(q))) return 1;
  if (n.includes(q)) return 2;
  if (qKompakt && firmenSchluessel(name).includes(qKompakt)) return 3;
  return -1;
}

// Bester Rang über den angezeigten Namen und die weiteren Namen
function rangVon(v, q, qKompakt) {
  let bester = -1;
  for (const n of [v.name, ...(v.alias || [])]) {
    const r = rang(n, q, qKompakt);
    if (r >= 0 && (bester < 0 || r < bester)) bester = r;
  }
  return bester;
}

/* Beide Listen zusammenführen: Partner zuerst; NESTplay-Unternehmen, die
   schon als Partner drinstehen (gleiche NESTplay-ID oder gleicher Name),
   nicht doppelt. */
export function firmenVorschlaege(partner, nestplay) {
  const npNachRef = new Map((nestplay || []).map((c) => [c.ref, c]));
  const npNachName = new Map((nestplay || []).map((c) => [firmenSchluessel(c.name), c]));
  const benutzt = new Set();
  const liste = [];
  for (const p of partner || []) {
    const np = (p.nestplay_ref && npNachRef.get(p.nestplay_ref)) || npNachName.get(firmenSchluessel(p.name));
    if (np) benutzt.add(np.ref);
    liste.push({
      key: "p:" + p.id,
      name: p.name,
      partnerId: p.id,
      ref: p.nestplay_ref || (np ? np.ref : null),
      count: np ? np.count : 0,
    });
  }
  const partnerNamen = new Set(liste.map((x) => firmenSchluessel(x.name)));
  for (const c of nestplay || []) {
    if (benutzt.has(c.ref) || partnerNamen.has(firmenSchluessel(c.name))) continue;
    liste.push({ key: "n:" + c.ref, name: c.name, partnerId: null, ref: c.ref, count: c.count });
  }
  return liste;
}

export default function FirmenAuswahl({
  label = "Unternehmen",
  wert,            // Text im Feld
  partnerId,       // gewählter Partner (oder null)
  nestplayRef,     // gewählte NESTplay-Referenz (oder null)
  vorschlaege,     // Ergebnis von firmenVorschlaege()
  onText,          // (text) – Freitext, Auswahl wird zurückgesetzt
  onWahl,          // (eintrag) – Vorschlag gewählt
  required = false,
  freitextHinweis = "wird als neuer Name verwendet",
  id,                                  // optional: id des Eingabefelds (für das Label)
  className = "field combo-field",     // Hülle, z. B. "jg-feld combo-field"
  placeholder = "Ersten Buchstaben eingeben …",
}) {
  const [offen, setOffen] = useState(false);
  const [aktiv, setAktiv] = useState(-1);

  const q = String(wert || "").trim().toLowerCase();
  const treffer = useMemo(() => {
    if (!q) return [];
    const qKompakt = firmenSchluessel(q);
    return (vorschlaege || [])
      .map((v, i) => ({ v, i, r: rangVon(v, q, qKompakt) }))
      .filter((x) => x.r >= 0)
      .sort((a, b) => a.r - b.r || (a.v.partnerId ? 0 : 1) - (b.v.partnerId ? 0 : 1) || a.v.name.localeCompare(b.v.name, "de"))
      .slice(0, 8)
      .map((x) => x.v);
  }, [q, vorschlaege]);

  // Schon exakt gewählt? Dann keine Liste mehr zeigen.
  const gewaehlt = Boolean(partnerId || nestplayRef) && treffer.some((t) => t.name === wert);
  const zeigen = offen && q && !gewaehlt;

  function waehle(v) {
    onWahl(v);
    setOffen(false);
    setAktiv(-1);
  }

  function taste(e) {
    if (!zeigen || !treffer.length) {
      if (e.key === "ArrowDown" && q) { setOffen(true); e.preventDefault(); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setAktiv((a) => (a + 1) % treffer.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAktiv((a) => (a <= 0 ? treffer.length - 1 : a - 1)); }
    else if (e.key === "Enter" && aktiv >= 0) { e.preventDefault(); waehle(treffer[aktiv]); }
    else if (e.key === "Escape") { setOffen(false); setAktiv(-1); }
  }

  const listId = id ? id + "-liste" : "firmen-vorschlaege-" + label.replace(/\W+/g, "").toLowerCase();

  return (
    <div className={className}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id} type="text" value={wert} autoComplete="off"
        placeholder={placeholder}
        role="combobox" aria-expanded={zeigen && treffer.length > 0} aria-controls={listId} aria-autocomplete="list"
        onChange={(e) => { onText(e.target.value); setOffen(true); setAktiv(-1); }}
        onFocus={() => setOffen(true)}
        onBlur={() => setTimeout(() => setOffen(false), 150)}
        onKeyDown={taste}
        required={required}
      />
      {partnerId ? <span className="combo-ok">✓ NEST-Partner{nestplayRef ? " · mit NESTplay verbunden" : ""}</span>
        : nestplayRef && nestplayRef !== wert ? <span className="combo-ok">✓ aus NESTplay übernommen</span> : null}
      {zeigen && treffer.length ? (
        <div className="combo-list" id={listId} role="listbox">
          {treffer.map((v, i) => (
            <button
              type="button" role="option" aria-selected={i === aktiv}
              className={"combo-item" + (i === aktiv ? " aktiv" : "")} key={v.key}
              onMouseDown={(e) => { e.preventDefault(); waehle(v); }}
              onMouseEnter={() => setAktiv(i)}
            >
              <span>{v.name}</span>
              <span className="combo-tags">
                {v.partnerId ? <span className="combo-partner">NEST-Partner</span> : null}
                {v.count ? <span className="combo-count">{v.count} {v.count === 1 ? "Spiel" : "Spiele"}</span> : null}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {zeigen && !treffer.length ? (
        <div className="combo-list"><div className="combo-empty">Kein Treffer – „{String(wert).trim()}" {freitextHinweis}.</div></div>
      ) : null}
    </div>
  );
}
