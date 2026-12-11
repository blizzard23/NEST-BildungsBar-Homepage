/* =========================================================
   Ausbildungscheck 2027 – Leitfaden, Regeln und Preise.
   Wird von der Seite (/ausbildungscheck) UND den Routen unter
   /api/ausbildungscheck genutzt, damit Empfehlungen, Angebot in
   Lexoffice und HubSpot-Notiz immer dieselben Zahlen zeigen.

   Hier stehen bewusst keine Partnerdaten und keine Workshop-Preise:
   Dieses Repository ist öffentlich. Preise liegen in Supabase
   (vertrieb_einstellungen, Schlüssel "ausbildungscheck") und fallen
   sonst auf den Workshop-Preis aus den Zielen des Vertriebscockpits
   zurück. Bekannt und fest sind nur die Preise der offenen Termine.
   ========================================================= */

export const JAHR = 2027;

export const MONATE = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
export const MONATE_LANG = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];
export const TAGE = ["Mo", "Di", "Mi", "Do", "Fr"];
export const TAGESZEIT = ["vormittags", "nachmittags", "ganztags", "egal"];
export const DAUER = ["halber Tag", "ganzer Tag", "2 Termine à halber Tag", "offen"];
export const BUDGET = ["noch offen", "bis 1.000 €", "1.000 – 2.500 €", "2.500 – 5.000 €", "über 5.000 €"];
export const INTERESSE = ["ja", "vielleicht", "nein"];
export const JA_NEIN = ["ja", "nein"];
export const TEAM = ["Mike", "Patrick"];

/* ---------- Angebote: was wir empfehlen können ---------- */
/* zielgruppe: wer teilnimmt (bestimmt die Teilnehmerzahl)
   offen: auch als offener Termin buchbar (einzelne Azubis, Staffelpreis)
   art: workshop (Preis aus den Einstellungen) · explore (inklusive oder Zusatzplatz) */
export const ANGEBOTE = {
  explore: {
    titel: "NEST Explore",
    art: "explore",
    zielgruppe: "schueler",
    text: "Euer Betrieb trifft bis zu 150 Schüler:innen. Ablauf und Moderation übernehmen wir.",
  },
  knigge: {
    titel: "Azubi Knigge",
    art: "workshop",
    zielgruppe: "azubis",
    offen: true,
    text: "Sicher auftreten vom ersten Tag an: Umgangsformen, Pünktlichkeit, Kundenkontakt und Kommunikation im Betrieb.",
  },
  kommunikation: {
    titel: "Kommunikation",
    art: "workshop",
    zielgruppe: "azubis",
    offen: true,
    text: "Klar reden, gut zuhören, Feedback geben und annehmen: im Team, mit Kund:innen und mit Ausbildenden.",
  },
  resilienz: {
    titel: "Resilienz",
    art: "workshop",
    zielgruppe: "azubis",
    offen: true,
    text: "Mit Druck, Prüfungsstress und Belastung umgehen und die eigenen Kraftquellen kennen.",
  },
  interkulturell: {
    titel: "Interkulturelle Kompetenz",
    art: "workshop",
    zielgruppe: "azubis",
    offen: true,
    text: "Zusammenarbeit in vielfältigen Teams: Herkunft, Sprache und Kultur als Stärke nutzen.",
  },
  lernen: {
    titel: "Lernmotivation & Selbstorganisation",
    art: "workshop",
    zielgruppe: "azubis",
    offen: true,
    text: "Lernen für Berufsschule und Prüfungen planen, dranbleiben, Zeit gut einteilen.",
  },
  bindung: {
    titel: "Azubi-Bindung",
    art: "workshop",
    zielgruppe: "ausbildende",
    text: "Für Ausbildende: Was Azubis im Betrieb hält und wie ihr Abbrüche früh erkennt.",
  },
  teamfuehrung: {
    titel: "Generationen & Teamführung",
    art: "workshop",
    zielgruppe: "ausbildende",
    text: "Für Ausbildende: Gen Z verstehen, gut anleiten und Generationen im Team zusammenbringen.",
  },
  evaluation: {
    titel: "Evaluationsworkshop",
    art: "workshop",
    zielgruppe: "azubis",
    text: "Wir werten euer Ausbildungsjahr gemeinsam mit den Azubis aus und leiten konkrete nächste Schritte ab.",
  },
};

export const OFFENE_ANGEBOTE = Object.keys(ANGEBOTE).filter((id) => ANGEBOTE[id].offen);

/* Inklusive Leistungen der Partnerschaft: Hinweise, keine Empfehlung mit Preis */
export const INKLUSIVE = {
  explore: { titel: "Euer NEST-Explore-Termin 2027", text: "Ein Termin pro Jahr ist in der Partnerschaft enthalten. Jetzt Schule und Datum festlegen." },
  nestplay: { titel: "NESTplay-Quiz", text: "Euer Betrieb als Live-Quiz im Unterricht. Einmal erstellt, setzen Lehrkräfte es immer wieder ein." },
  bildungsbar: { titel: "Berufsfelderkundung & BildungsBar", text: "Wir stellen euren Betrieb und eure Ausbildungsberufe an Schulen und in der BildungsBar vor." },
};

/* ---------- Themen: worüber der Partner spricht (Skalen, Top 3, Auswertung) ---------- */
/* Jedes Thema führt zu genau einem Angebot. */
export const THEMEN = {
  recruiting: { titel: "Passende Bewerber:innen finden", kurz: "Recruiting", angebot: "explore" },
  start: { titel: "Guter Start für neue Azubis", kurz: "Start", angebot: "knigge" },
  kommunikation: { titel: "Kommunikation", kurz: "Kommunikation", angebot: "kommunikation" },
  belastung: { titel: "Umgang mit Druck & Belastung", kurz: "Belastung", angebot: "resilienz" },
  vielfalt: { titel: "Vielfalt & Zusammenarbeit", kurz: "Vielfalt", angebot: "interkulturell" },
  lernen: { titel: "Lernen & Prüfungen", kurz: "Lernen", angebot: "lernen" },
  bindung: { titel: "Azubis halten", kurz: "Bindung", angebot: "bindung" },
  ausbildende: { titel: "Ausbildende stärken & Generationen", kurz: "Ausbildende", angebot: "teamfuehrung" },
  auswertung: { titel: "Ausbildung auswerten & verbessern", kurz: "Auswertung", angebot: "evaluation" },
};
export const THEMA_ZU_ANGEBOT = Object.fromEntries(Object.entries(THEMEN).map(([id, t]) => [t.angebot, id]));

/* ---------- Leitfaden: 8 Schritte, ca. 45 Minuten ---------- */
/* Skala immer: 1 = läuft schlecht / großer Bedarf, 5 = läuft sehr gut. */
export const SCHRITTE = [
  {
    id: "rueckblick",
    titel: "Rückblick 2026",
    minuten: 5,
    einstieg: "Wie lief das Ausbildungsjahr 2026 bei euch?",
    zahlen: [
      { id: "azubis", label: "Azubis aktuell" },
      { id: "abbrueche", label: "Abbrüche 2026" },
      { id: "unbesetzt", label: "Unbesetzte Plätze 2026" },
    ],
    partnerStand: true, // NESTplay-Spiele und Partner-Portal, automatisch abgefragt
    fragen: [
      { id: "zufriedenheit", kurz: "Zufriedenheit 2026", text: "Wie zufrieden seid ihr insgesamt mit dem Ausbildungsjahr 2026?", links: "unzufrieden", rechts: "sehr zufrieden", themen: ["auswertung"] },
      { id: "feedback", kurz: "Wissen, wie es den Azubis geht", text: "Wie gut wisst ihr, wie es euren Azubis wirklich geht?", links: "kaum", rechts: "sehr genau", themen: ["auswertung", "bindung"] },
    ],
  },
  {
    id: "recruiting",
    titel: "Recruiting 2027/28",
    minuten: 7,
    einstieg: "Wie viele Plätze wollt ihr besetzen, und wie findet ihr eure Azubis heute?",
    zahlen: [
      { id: "plaetze27", label: "Plätze ab Sommer 2027" },
      { id: "plaetze28", label: "Plätze 2028 (geplant)" },
    ],
    exploreFrage: true,
    fragen: [
      { id: "bewerbungen", kurz: "Passende Bewerbungen", text: "Wie gut findet ihr passende Bewerber:innen?", links: "sehr schwer", rechts: "sehr leicht", themen: ["recruiting"] },
      { id: "sichtbarkeit", kurz: "Bekanntheit bei Schüler:innen", text: "Wie bekannt seid ihr bei Schüler:innen in eurer Region?", links: "unbekannt", rechts: "sehr bekannt", themen: ["recruiting"] },
      { id: "schule", kurz: "Kontakte zu Schulen & Praktika", text: "Wie gut sind eure Kontakte zu Schulen und Praktikant:innen?", links: "kaum vorhanden", rechts: "sehr gut", themen: ["recruiting"] },
    ],
  },
  {
    id: "start",
    titel: "Start des neuen Jahrgangs",
    minuten: 4,
    einstieg: "Wer fängt 2027 bei euch an, und wie sehen die ersten Wochen aus?",
    zahlen: [{ id: "neue27", label: "Neue Azubis 2027" }],
    startMonat: true,
    fragen: [
      { id: "auftreten", kurz: "Auftreten in den ersten Wochen", text: "Wie sicher treten neue Azubis in den ersten Wochen auf (Umgangsformen, Pünktlichkeit, Kundenkontakt)?", links: "sehr unsicher", rechts: "sehr sicher", themen: ["start"] },
      { id: "onboarding", kurz: "Vorbereiteter Einstieg", text: "Wie gut ist der Einstieg für neue Azubis bei euch vorbereitet?", links: "kaum", rechts: "durchgeplant", themen: ["start"] },
    ],
  },
  {
    id: "alltag",
    titel: "Azubis im Alltag",
    minuten: 8,
    einstieg: "Wie erlebt ihr eure Azubis im Arbeitsalltag?",
    fragen: [
      { id: "kommunikation", kurz: "Kommunikation", text: "Wie gut klappt die Kommunikation eurer Azubis (im Team, mit Kund:innen, bei Feedback)?", links: "schlecht", rechts: "sehr gut", themen: ["kommunikation"] },
      { id: "belastung", kurz: "Umgang mit Belastung", text: "Wie gut kommen eure Azubis mit Druck und Belastung zurecht?", links: "schlecht", rechts: "sehr gut", themen: ["belastung"] },
      { id: "vielfalt", kurz: "Zusammenarbeit in vielfältigen Teams", text: "Wie gut funktioniert die Zusammenarbeit in vielfältigen Teams (Herkunft, Sprache, Kultur)?", links: "schlecht", rechts: "sehr gut", themen: ["vielfalt"] },
      { id: "lernen", kurz: "Lernen für Schule & Prüfung", text: "Wie gut organisieren sich eure Azubis beim Lernen für Berufsschule und Prüfungen?", links: "schlecht", rechts: "sehr gut", themen: ["lernen"] },
    ],
  },
  {
    id: "ausbildende",
    titel: "Ausbildende",
    minuten: 6,
    einstieg: "Wer bildet bei euch aus, und was brauchen diese Kolleg:innen?",
    zahlen: [{ id: "ausbildende", label: "Ausbildende / Ausbildungsbeauftragte" }],
    fragen: [
      { id: "erfahrung", kurz: "Sicherheit in der Anleitung", text: "Wie sicher fühlen sich eure Ausbildenden in der Anleitung von Azubis?", links: "unsicher", rechts: "sehr sicher", themen: ["ausbildende"] },
      { id: "generationen", kurz: "Miteinander der Generationen", text: "Wie gut verstehen sich die Generationen im Team?", links: "schlecht", rechts: "sehr gut", themen: ["ausbildende"] },
      { id: "bindung", kurz: "Azubis nach der Ausbildung halten", text: "Wie gut gelingt es euch, Azubis nach der Ausbildung zu halten?", links: "schlecht", rechts: "sehr gut", themen: ["bindung"] },
    ],
  },
  {
    id: "rahmen",
    titel: "Rahmen",
    minuten: 5,
    einstieg: "Wer entscheidet bei euch über Workshops, und wann passt es zeitlich?",
    rahmen: true,
    fragen: [],
  },
  {
    id: "offen",
    titel: "Offene Termine",
    minuten: 5,
    einstieg: "Habt ihr einzelne Azubis, die bei einem offenen Termin mit Azubis anderer Betriebe mitmachen könnten?",
    offen: true,
    fragen: [],
  },
  {
    id: "top3",
    titel: "Eure Top 3",
    minuten: 5,
    einstieg: "Wenn ihr 2027 nur drei Themen angehen könntet: Welche wären das?",
    top3: true,
    fragen: [],
  },
];

export const FRAGEN = SCHRITTE.flatMap((s) => s.fragen.map((f) => ({ ...f, schritt: s.id })));
export const FRAGE = Object.fromEntries(FRAGEN.map((f) => [f.id, f]));
export const ZAHL_FELDER = SCHRITTE.flatMap((s) => s.zahlen || []);
export const GESAMT_MINUTEN = SCHRITTE.reduce((s, x) => s + x.minuten, 0);

/* ---------- Einstellungen (Preise) ---------- */
export const EINSTELLUNGEN_STANDARD = {
  preise: {},                 // je Angebot netto in €, leer = Workshop-Preis aus den Zielen
  offenStaffel: [100, 75, 50], // 1. Azubi, 2. Azubi, ab dem 3. Azubi (je offenem Termin)
  offenBis: 4,                // bis zu so vielen Teilnehmenden empfehlen wir den offenen Termin
  paketRabatt: 10,            // % Nachlass, wenn mindestens zwei Workshops im Betrieb zusammen gebucht werden
  mwst: 19,                   // für den Angebotsentwurf in Lexoffice
  gueltigTage: 30,            // Angebot gültig für … Tage
  hinweis: "Alle Preise netto zzgl. gesetzlicher MwSt.",
};

/* Werte aus Supabase + Preise aus den Zielen des Vertriebscockpits zusammenführen */
export function einstellungenMitStandard(gespeichert, ziele) {
  const g = gespeichert && typeof gespeichert === "object" ? gespeichert : {};
  return {
    ...EINSTELLUNGEN_STANDARD,
    ...g,
    preise: { ...(g.preise || {}) },
    offenStaffel: Array.isArray(g.offenStaffel) && g.offenStaffel.length === 3 ? g.offenStaffel : EINSTELLUNGEN_STANDARD.offenStaffel,
    standardWorkshop: zahl(ziele?.preisWorkshop),
    standardExplore: zahl(ziele?.preisZusatz),
  };
}

export function preisVon(angebotId, e) {
  const eigen = e?.preise?.[angebotId];
  if (eigen !== null && eigen !== undefined && eigen !== "" && Number.isFinite(Number(eigen))) return Number(eigen);
  return angebotId === "explore" ? zahl(e?.standardExplore) : zahl(e?.standardWorkshop);
}

/* Offener Termin: 1. Azubi 100 €, 2. Azubi 75 €, ab dem 3. Azubi je 50 € */
export function offenerPreis(anzahl, staffel = EINSTELLUNGEN_STANDARD.offenStaffel) {
  const n = Math.max(0, Math.floor(zahl(anzahl)));
  let summe = 0;
  for (let i = 0; i < n; i++) summe += zahl(staffel[Math.min(i, staffel.length - 1)]);
  return summe;
}

/* ---------- kleine Helfer ---------- */
export function zahl(v) {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? 0 : n;
}
const hat = (v) => v !== null && v !== undefined && v !== "";
export const euro = (n) =>
  `${Number(n || 0).toLocaleString("de-DE", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
export const monateText = (liste) =>
  Array.isArray(liste) && liste.length
    ? [...liste].sort((a, b) => a - b).map((m) => MONATE_LANG[m - 1]).join(", ")
    : "";

export function leereAntworten() {
  return { meta: {}, zahlen: {}, werte: {}, notizen: {}, flags: {}, rahmen: {}, offen: { anzahl: {} }, top3: [], anpassungen: {} };
}

/* ---------- Eingaben bereinigen (Server, bevor gespeichert wird) ---------- */
const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : undefined);
const ganz = (v, min, max) => {
  if (!hat(v)) return undefined;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};
const eins = (v, liste) => (liste.includes(v) ? v : undefined);
const mehrere = (v, liste) => (Array.isArray(v) ? [...new Set(v.filter((x) => liste.includes(x)))] : undefined);
const monate = (v) => (Array.isArray(v) ? [...new Set(v.map(Number).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))].sort((a, b) => a - b) : undefined);
const sauber = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const NOTIZ_SCHLUESSEL = new Set([...FRAGEN.map((f) => f.id), ...SCHRITTE.map((s) => s.id), "partner"]);
export const PORTAL_STATUS = {
  registriert: "registriert",
  pruefen: "Login wartet auf Freigabe",
  unzugeordnet: "registriert, aber keinem Partner zugeordnet",
  nicht: "noch nicht registriert",
};

export function bereinigen(roh) {
  const r = roh && typeof roh === "object" ? roh : {};
  const meta = r.meta || {};
  const flags = r.flags || {};
  const rahmen = r.rahmen || {};
  const offen = r.offen || {};

  const zahlen = {};
  for (const z of ZAHL_FELDER) {
    const n = ganz(r.zahlen?.[z.id], 0, 9999);
    if (n !== undefined) zahlen[z.id] = n;
  }
  const werte = {};
  for (const f of FRAGEN) {
    const n = ganz(r.werte?.[f.id], 1, 5);
    if (n !== undefined) werte[f.id] = n;
  }
  const notizen = {};
  for (const [k, v] of Object.entries(r.notizen || {})) {
    if (NOTIZ_SCHLUESSEL.has(k) && typeof v === "string" && v.trim()) notizen[k] = v.slice(0, 3000);
  }
  const anzahl = {};
  for (const id of OFFENE_ANGEBOTE) {
    const n = ganz(offen.anzahl?.[id], 0, 99);
    if (n) anzahl[id] = n;
  }
  const anpassungen = {};
  for (const [id, a] of Object.entries(r.anpassungen || {})) {
    if (!ANGEBOTE[id] || !a || typeof a !== "object") continue;
    const x = sauber({
      format: eins(a.format, ["offen", "inhouse"]),
      teilnehmende: ganz(a.teilnehmende, 0, 999),
      aus: a.aus === true ? true : undefined,
      dazu: a.dazu === true ? true : undefined,
    });
    if (Object.keys(x).length) anpassungen[id] = x;
  }

  return {
    meta: sauber({
      name: text(meta.name, 120),
      rolle: text(meta.rolle, 120),
      gefuehrtVon: text(meta.gefuehrtVon, 60),
      datum: typeof meta.datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(meta.datum) ? meta.datum : undefined,
    }),
    zahlen,
    werte,
    notizen,
    flags: sauber({
      exploreGebucht: eins(flags.exploreGebucht, JA_NEIN),
      startMonat: ganz(flags.startMonat, 1, 12),
      nestplayWunsch: eins(flags.nestplayWunsch, INTERESSE),
    }),
    partner: partnerBereinigen(r.partner),
    rahmen: sauber({
      entscheider: text(rahmen.entscheider, 200),
      entscheiderDabei: eins(rahmen.entscheiderDabei, JA_NEIN),
      budget: eins(rahmen.budget, BUDGET),
      budgetZeitpunkt: text(rahmen.budgetZeitpunkt, 200),
      monate: monate(rahmen.monate),
      tage: mehrere(rahmen.tage, TAGE),
      dauer: eins(rahmen.dauer, DAUER),
    }),
    offen: sauber({
      interesse: eins(offen.interesse, INTERESSE),
      anzahl,
      monate: monate(offen.monate),
      tage: mehrere(offen.tage, TAGE),
      tageszeit: eins(offen.tageszeit, TAGESZEIT),
    }),
    top3: Array.isArray(r.top3) ? [...new Set(r.top3.filter((t) => THEMEN[t]))].slice(0, 3) : [],
    anpassungen,
  };
}

/* Stand der Partnerschaft beim Gespräch (NESTplay, Partner-Portal), damit
   Zusammenfassung und HubSpot-Notiz ihn enthalten */
function partnerBereinigen(roh) {
  if (!roh || typeof roh !== "object") return undefined;
  const x = sauber({
    abgerufen: typeof roh.abgerufen === "string" && !Number.isNaN(Date.parse(roh.abgerufen)) ? roh.abgerufen.slice(0, 40) : undefined,
    nestplayKonto: typeof roh.nestplayKonto === "boolean" ? roh.nestplayKonto : undefined,
    live: ganz(roh.live, 0, 9999),
    entwuerfe: ganz(roh.entwuerfe, 0, 9999),
    spiele: Array.isArray(roh.spiele) ? roh.spiele.filter((n) => typeof n === "string" && n.trim()).slice(0, 30).map((n) => n.slice(0, 120)) : undefined,
    runden: ganz(roh.runden, 0, 999999),
    spieler: ganz(roh.spieler, 0, 9999999),
    portal: eins(roh.portal, Object.keys(PORTAL_STATUS)),
    logins: ganz(roh.logins, 0, 999),
  });
  return Object.keys(x).length > 1 ? x : undefined;
}

/* Aus der Antwort von /api/ausbildungscheck/partner den Stand zum Speichern bilden */
export function partnerSchnappschuss(stand) {
  if (!stand) return null;
  const np = stand.nestplay?.eingerichtet && !stand.nestplay?.fehler ? stand.nestplay : null;
  const po = stand.portal && !stand.portal.fehler ? stand.portal : null;
  if (!np && !po) return null;
  return partnerBereinigen({
    abgerufen: stand.abgerufen,
    ...(np
      ? {
          nestplayKonto: np.konten.length > 0,
          live: np.live,
          entwuerfe: np.entwuerfe,
          spiele: np.spiele.filter((g) => g.live).map((g) => g.name),
          runden: np.runden,
          spieler: np.spieler,
        }
      : {}),
    ...(po ? { portal: po.status, logins: po.logins.length } : {}),
  });
}

const tausend = (n) => Number(n || 0).toLocaleString("de-DE");

/* Eine Zeile für Zusammenfassung und HubSpot */
export function partnerText(p) {
  if (!p) return "";
  const teile = [];
  if (hat(p.live)) {
    if (!p.nestplayKonto && !p.live && !p.entwuerfe) teile.push("NESTplay: noch kein Konto und kein Spiel");
    else {
      const namen = (p.spiele || []).slice(0, 10);
      const weitere = p.live - namen.length;
      const liste = namen.length ? ` (${namen.join(", ")}${weitere > 0 ? ` und ${weitere} weitere` : ""})` : "";
      const spiele = p.live ? `${p.live} ${p.live === 1 ? "Spiel" : "Spiele"} online${liste}` : "kein Spiel online";
      const entwurf = p.entwuerfe ? `, ${p.entwuerfe} ${p.entwuerfe === 1 ? "Entwurf" : "Entwürfe"}` : "";
      const gespielt = p.runden ? ` · ${tausend(p.runden)} ${p.runden === 1 ? "Runde" : "Runden"} gespielt, ${tausend(p.spieler)} Mitspielende` : " · noch nicht gespielt";
      teile.push(`NESTplay: ${spiele}${entwurf}${gespielt}`);
    }
  }
  if (p.portal) {
    const logins = p.logins ? ` (${p.logins} ${p.logins === 1 ? "Login" : "Logins"})` : "";
    teile.push(`Partner-Portal: ${PORTAL_STATUS[p.portal]}${logins}`);
  }
  return teile.join(" · ");
}

export function einstellungenBereinigen(roh) {
  const r = roh && typeof roh === "object" ? roh : {};
  const preise = {};
  for (const id of Object.keys(ANGEBOTE)) {
    const v = r.preise?.[id];
    if (!hat(v)) continue;
    const n = Math.round(Number(String(v).replace(",", ".")) * 100) / 100;
    if (Number.isFinite(n) && n >= 0 && n <= 100000) preise[id] = n;
  }
  const staffel = Array.isArray(r.offenStaffel) ? r.offenStaffel.map((v) => Number(String(v).replace(",", "."))) : [];
  return {
    preise,
    offenStaffel: staffel.length === 3 && staffel.every((n) => Number.isFinite(n) && n >= 0 && n <= 10000)
      ? staffel
      : EINSTELLUNGEN_STANDARD.offenStaffel,
    offenBis: ganz(r.offenBis, 0, 99) ?? EINSTELLUNGEN_STANDARD.offenBis,
    paketRabatt: ganz(r.paketRabatt, 0, 50) ?? EINSTELLUNGEN_STANDARD.paketRabatt,
    mwst: ganz(r.mwst, 0, 19) ?? EINSTELLUNGEN_STANDARD.mwst,
    gueltigTage: ganz(r.gueltigTage, 1, 365) ?? EINSTELLUNGEN_STANDARD.gueltigTage,
    hinweis: text(r.hinweis, 300) ?? EINSTELLUNGEN_STANDARD.hinweis,
  };
}

/* ---------- Auswertung eines Gesprächs ---------- */

/* Durchschnitt der Skalenwerte je Thema (1–5), null wenn nichts beantwortet */
export function themenWerte(a) {
  const out = {};
  for (const id of Object.keys(THEMEN)) {
    const werte = FRAGEN.filter((f) => f.themen.includes(id)).map((f) => a?.werte?.[f.id]).filter(hat);
    out[id] = werte.length ? werte.reduce((s, w) => s + w, 0) / werte.length : null;
  }
  return out;
}

/* Bedarf je Thema von 0 (läuft) bis 1 (großer Bedarf), mit Zuschlägen aus den Zahlen */
export function bedarf(a) {
  const werte = themenWerte(a);
  const z = a?.zahlen || {};
  const out = {};
  for (const id of Object.keys(THEMEN)) {
    let b = werte[id] === null ? null : (5 - werte[id]) / 4;
    // Ohne Skalenwert zählt eine Zahl allein nicht als klarer Bedarf (0,4 + Zuschlag < 0,75)
    const plus = (x) => (b = Math.min(1, (b ?? 0.4) + x));
    if (id === "recruiting" && zahl(z.unbesetzt) > 0) plus(0.25);
    if (id === "bindung" && zahl(z.abbrueche) > 0) plus(0.25);
    if (id === "auswertung" && zahl(z.abbrueche) >= 2) plus(0.15);
    if (id === "start" && hat(z.neue27) && zahl(z.neue27) === 0 && b !== null) b *= 0.3;
    out[id] = b;
  }
  return out;
}

function begruendung(themaId, a, platz) {
  const gruende = [];
  if (platz >= 0) gruende.push(`Eure Priorität ${platz + 1}`);
  for (const f of FRAGEN) {
    const w = a?.werte?.[f.id];
    if (f.themen.includes(themaId) && hat(w) && w <= 2) gruende.push(`„${f.kurz}“ mit ${w} von 5 bewertet`);
  }
  const z = a?.zahlen || {};
  if (themaId === "recruiting" && zahl(z.unbesetzt) > 0) gruende.push(`${z.unbesetzt} unbesetzte ${z.unbesetzt === 1 ? "Platz" : "Plätze"} 2026`);
  if (themaId === "bindung" && zahl(z.abbrueche) > 0) gruende.push(`${z.abbrueche} ${z.abbrueche === 1 ? "Abbruch" : "Abbrüche"} 2026`);
  const angebot = THEMEN[themaId].angebot;
  const n = zahl(a?.offen?.anzahl?.[angebot]);
  if (n > 0) gruende.push(`${n} ${n === 1 ? "Azubi" : "Azubis"} für einen offenen Termin genannt`);
  return gruende;
}

function standardTeilnehmende(angebotId, a) {
  const z = a?.zahlen || {};
  const offen = zahl(a?.offen?.anzahl?.[angebotId]);
  if (offen > 0) return offen;
  const g = ANGEBOTE[angebotId].zielgruppe;
  if (g === "ausbildende") return zahl(z.ausbildende);
  if (angebotId === "knigge") return zahl(z.neue27) || zahl(z.azubis);
  if (g === "schueler") return 0;
  return zahl(z.azubis);
}

function zeitraum(angebotId, format, a) {
  if (format === "offen") return monateText(a?.offen?.monate) || "nach Absprache";
  if (angebotId === "knigge" && a?.flags?.startMonat) return `zum Ausbildungsstart (${MONATE_LANG[a.flags.startMonat - 1]} ${JAHR})`;
  return monateText(a?.rahmen?.monate) || "nach Absprache";
}

/* Höchstens drei Empfehlungen. Reihenfolge: Top 3 des Partners, dann von uns
   ergänzte Themen, dann alles mit klarem Bedarf (Skala im Schnitt 2 oder schlechter). */
export const MAX_EMPFEHLUNGEN = 3;
const KLARER_BEDARF = 0.75;

export function empfehlungen(antworten, e) {
  const a = antworten || leereAntworten();
  const anp = a.anpassungen || {};
  const b = bedarf(a);
  const top3 = a.top3 || [];

  const kandidaten = Object.keys(THEMEN).map((themaId) => {
    const angebotId = THEMEN[themaId].angebot;
    const platz = top3.indexOf(themaId);
    const dazu = anp[angebotId]?.dazu === true;
    const wichtig = platz >= 0 ? 0 : dazu ? 1 : 2;
    return { themaId, angebotId, platz, wichtig, bedarf: b[themaId] ?? 0, dazu };
  });

  const gewaehlt = kandidaten
    .filter((k) => !anp[k.angebotId]?.aus && (k.platz >= 0 || k.dazu || k.bedarf >= KLARER_BEDARF))
    .sort((x, y) => x.wichtig - y.wichtig || (x.platz - y.platz) || y.bedarf - x.bedarf)
    .slice(0, MAX_EMPFEHLUNGEN);

  const liste = gewaehlt.map((k) => {
    const angebot = ANGEBOTE[k.angebotId];
    const tnStandard = standardTeilnehmende(k.angebotId, a);
    const teilnehmende = hat(anp[k.angebotId]?.teilnehmende) ? anp[k.angebotId].teilnehmende : tnStandard;
    const offenMoeglich = Boolean(angebot.offen);
    const offenAutomatisch =
      offenMoeglich && (zahl(a.offen?.anzahl?.[k.angebotId]) > 0 || (teilnehmende > 0 && teilnehmende <= zahl(e?.offenBis)));
    const format = offenMoeglich ? anp[k.angebotId]?.format || (offenAutomatisch ? "offen" : "inhouse") : "inhouse";

    let preis = 0;
    let inklusive = false;
    let einheit = "Workshop im Betrieb";
    if (angebot.art === "explore") {
      inklusive = a.flags?.exploreGebucht !== "ja";
      preis = inklusive ? 0 : preisVon("explore", e);
      einheit = inklusive ? "inklusive in eurer Partnerschaft" : "weiterer Termin";
    } else if (format === "offen") {
      preis = offenerPreis(Math.max(1, teilnehmende), e?.offenStaffel);
      einheit = `offener Termin für ${Math.max(1, teilnehmende)} ${Math.max(1, teilnehmende) === 1 ? "Azubi" : "Azubis"}`;
    } else {
      preis = preisVon(k.angebotId, e);
    }

    let alternative = null;
    if (offenMoeglich) {
      alternative =
        format === "offen"
          ? { format: "inhouse", preis: preisVon(k.angebotId, e), text: "Als eigener Workshop im Betrieb" }
          : { format: "offen", preis: offenerPreis(Math.max(1, teilnehmende), e?.offenStaffel), text: `Als offener Termin für ${Math.max(1, teilnehmende)} ${Math.max(1, teilnehmende) === 1 ? "Azubi" : "Azubis"}` };
    }

    return {
      ...k,
      titel: angebot.titel,
      text: angebot.text,
      themaTitel: THEMEN[k.themaId].titel,
      zielgruppe: angebot.zielgruppe,
      format,
      offenMoeglich,
      teilnehmende,
      preis,
      preisFehlt: !inklusive && preis <= 0,
      inklusive,
      einheit,
      alternative,
      zeitraum: zeitraum(k.angebotId, format, a),
      gruende: begruendung(k.themaId, a, k.platz),
    };
  });

  const summe = liste.reduce((s, x) => s + x.preis, 0);
  const imBetrieb = liste.filter((x) => x.format === "inhouse" && x.preis > 0 && ANGEBOTE[x.angebotId].art === "workshop");
  let paket = null;
  if (imBetrieb.length >= 2 && zahl(e?.paketRabatt) > 0) {
    const basis = imBetrieb.reduce((s, x) => s + x.preis, 0);
    const rabatt = Math.round(basis * zahl(e.paketRabatt)) / 100;
    paket = {
      titel: `Paket ${imBetrieb.map((x) => x.titel).join(" + ")}`,
      ids: imBetrieb.map((x) => x.angebotId),
      basis,
      rabatt,
      prozent: zahl(e.paketRabatt),
      preis: basis - rabatt,
      gesamt: summe - rabatt,
    };
  }

  const nochMoeglich = kandidaten
    .filter((k) => !liste.some((x) => x.angebotId === k.angebotId))
    .sort((x, y) => y.bedarf - x.bedarf)
    .map((k) => ({ angebotId: k.angebotId, titel: ANGEBOTE[k.angebotId].titel, themaTitel: THEMEN[k.themaId].titel }));

  return { liste, summe, paket, nochMoeglich, inklusive: inklusiveHinweise(a, liste) };
}

function inklusiveHinweise(a, liste) {
  const out = [];
  const w = a?.werte || {};
  const exploreEmpfohlen = liste.some((x) => x.angebotId === "explore");
  const recruitingThema = (a?.top3 || []).includes("recruiting") || zahl(a?.zahlen?.unbesetzt) > 0 || zahl(a?.zahlen?.plaetze27) > 0;
  if (!exploreEmpfohlen && a?.flags?.exploreGebucht !== "ja" && recruitingThema) out.push({ id: "explore", ...INKLUSIVE.explore });
  const nestplayWunsch = a?.flags?.nestplayWunsch === "ja" || a?.flags?.nestplayWunsch === "vielleicht";
  if (nestplayWunsch || (hat(w.sichtbarkeit) && w.sichtbarkeit <= 3)) out.push({ id: "nestplay", ...INKLUSIVE.nestplay });
  if (hat(w.schule) && w.schule <= 3) out.push({ id: "bildungsbar", ...INKLUSIVE.bildungsbar });
  return out;
}

/* Wie weit ist das Gespräch? Für Fortschritt und Liste */
export function fortschritt(a) {
  const x = a || {};
  const erledigt = SCHRITTE.map((s) => {
    if (s.top3) return (x.top3 || []).length > 0;
    if (s.rahmen) return Boolean(x.rahmen?.budget || x.rahmen?.entscheider || (x.rahmen?.monate || []).length);
    if (s.offen) return Boolean(x.offen?.interesse);
    const fragen = s.fragen.filter((f) => hat(x.werte?.[f.id])).length;
    return fragen === s.fragen.length;
  });
  return { erledigt, anzahl: erledigt.filter(Boolean).length, gesamt: SCHRITTE.length };
}

/* ---------- Zusammenfassung als Text (HubSpot-Notiz, Zwischenablage) ---------- */
export function zusammenfassung(firmaName, antworten, e) {
  const a = antworten || leereAntworten();
  const emp = empfehlungen(a, e);
  const z = a.zahlen || {};
  const zeilen = [];
  const zz = (v) => (hat(v) ? String(v) : "–");

  zeilen.push(`Ausbildungscheck ${JAHR} – ${firmaName}`);
  const wer = [a.meta?.datum ? new Date(a.meta.datum).toLocaleDateString("de-DE") : "", a.meta?.gefuehrtVon ? `geführt von ${a.meta.gefuehrtVon}` : "", a.meta?.name ? `mit ${a.meta.name}${a.meta.rolle ? ` (${a.meta.rolle})` : ""}` : ""].filter(Boolean).join(" · ");
  if (wer) zeilen.push(wer);
  zeilen.push("");
  zeilen.push("PROFIL");
  zeilen.push(`Azubis aktuell: ${zz(z.azubis)} · Abbrüche 2026: ${zz(z.abbrueche)} · Unbesetzt 2026: ${zz(z.unbesetzt)}`);
  zeilen.push(`Plätze 2027: ${zz(z.plaetze27)} · Plätze 2028: ${zz(z.plaetze28)} · Neue Azubis 2027: ${zz(z.neue27)} · Ausbildende: ${zz(z.ausbildende)}`);
  const tw = themenWerte(a);
  const skalen = Object.entries(tw).filter(([, v]) => v !== null).map(([id, v]) => `${THEMEN[id].kurz} ${v.toLocaleString("de-DE", { maximumFractionDigits: 1 })}`);
  if (skalen.length) zeilen.push(`Skalen (1–5): ${skalen.join(" · ")}`);
  if ((a.top3 || []).length) zeilen.push(`Top 3 des Partners: ${a.top3.map((t, i) => `${i + 1}. ${THEMEN[t].titel}`).join(" · ")}`);
  const partner = partnerText(a.partner);
  if (partner) zeilen.push(partner);
  if (a.flags?.nestplayWunsch) zeilen.push(`Neues oder überarbeitetes NESTplay-Spiel ${JAHR}: ${a.flags.nestplayWunsch}`);
  zeilen.push("");
  zeilen.push("EMPFEHLUNGEN");
  if (!emp.liste.length) zeilen.push("Noch keine Empfehlung.");
  for (const x of emp.liste) {
    const preis = x.inklusive ? "inklusive" : x.preisFehlt ? "Preis folgt" : euro(x.preis);
    zeilen.push(`- ${x.titel} (${x.einheit}) · ${preis} · Zeitraum: ${x.zeitraum}`);
  }
  if (emp.paket) zeilen.push(`Paket: ${emp.paket.titel} für ${euro(emp.paket.preis)} statt ${euro(emp.paket.basis)} (−${emp.paket.prozent} %)`);
  if (emp.inklusive.length) zeilen.push(`Inklusive nutzen: ${emp.inklusive.map((x) => x.titel).join(", ")}`);
  zeilen.push("");
  zeilen.push("RAHMEN");
  const r = a.rahmen || {};
  zeilen.push(`Entscheidet: ${r.entscheider || "–"}${r.entscheiderDabei ? ` (im Gespräch dabei: ${r.entscheiderDabei})` : ""}`);
  zeilen.push(`Budget 2027: ${r.budget || "–"}${r.budgetZeitpunkt ? ` · festgelegt: ${r.budgetZeitpunkt}` : ""}`);
  zeilen.push(`Zeitfenster: ${monateText(r.monate) || "–"}${(r.tage || []).length ? ` · Tage: ${r.tage.join(", ")}` : ""}${r.dauer ? ` · Dauer: ${r.dauer}` : ""}`);
  const o = a.offen || {};
  const offeneZeilen = Object.entries(o.anzahl || {}).map(([id, n]) => `${ANGEBOTE[id].titel}: ${n}`);
  zeilen.push(`Offene Termine: Interesse ${o.interesse || "–"}${offeneZeilen.length ? ` · ${offeneZeilen.join(", ")}` : ""}${(o.monate || []).length ? ` · ${monateText(o.monate)}` : ""}${(o.tage || []).length ? ` · ${o.tage.join(", ")}` : ""}${o.tageszeit ? ` · ${o.tageszeit}` : ""}`);

  const notizen = [];
  for (const s of SCHRITTE) {
    const teile = [];
    if (a.notizen?.[s.id]) teile.push(a.notizen[s.id]);
    if (s.partnerStand && a.notizen?.partner) teile.push(`NESTplay & Partner-Portal: ${a.notizen.partner}`);
    for (const f of s.fragen) if (a.notizen?.[f.id]) teile.push(`${f.kurz}: ${a.notizen[f.id]}`);
    if (teile.length) notizen.push(`${s.titel}: ${teile.join(" | ")}`);
  }
  if (notizen.length) {
    zeilen.push("");
    zeilen.push("NOTIZEN");
    zeilen.push(...notizen);
  }
  return zeilen.join("\n");
}

/* ---------- Auswertung über alle Partner ---------- */
export function auswertungGesamt(checks, e) {
  const mitDaten = checks.filter((c) => c.antworten && (Object.keys(c.antworten.werte || {}).length || (c.antworten.top3 || []).length));
  const themen = Object.keys(THEMEN).map((id) => ({ id, ...THEMEN[id], nennungen: 0, punkte: 0, bedarf: 0, summe: 0, anzahl: 0 }));
  const proThema = Object.fromEntries(themen.map((t) => [t.id, t]));
  const offen = OFFENE_ANGEBOTE.map((id) => ({ id, titel: ANGEBOTE[id].titel, betriebe: 0, azubis: 0, umsatz: 0, monate: Array(12).fill(0) }));
  const proOffen = Object.fromEntries(offen.map((o) => [o.id, o]));
  const angebote = Object.keys(ANGEBOTE).map((id) => ({ id, titel: ANGEBOTE[id].titel, anzahl: 0, summe: 0 }));
  const proAngebot = Object.fromEntries(angebote.map((x) => [x.id, x]));
  const kennzahlen = { gespraeche: mitDaten.length, abgeschlossen: 0, azubis: 0, abbrueche: 0, unbesetzt: 0, neue27: 0, plaetze27: 0, volumen: 0, offenInteresse: 0 };
  const budget = Object.fromEntries(BUDGET.map((x) => [x, 0]));

  for (const c of mitDaten) {
    const a = c.antworten;
    if (c.status === "abgeschlossen") kennzahlen.abgeschlossen++;
    for (const k of ["azubis", "abbrueche", "unbesetzt", "neue27", "plaetze27"]) kennzahlen[k] += zahl(a.zahlen?.[k]);
    (a.top3 || []).forEach((t, i) => {
      proThema[t].nennungen++;
      proThema[t].punkte += 3 - i;
    });
    const tw = themenWerte(a);
    const b = bedarf(a);
    for (const id of Object.keys(THEMEN)) {
      if (tw[id] !== null) {
        proThema[id].summe += tw[id];
        proThema[id].anzahl++;
      }
      if ((b[id] ?? 0) >= KLARER_BEDARF) proThema[id].bedarf++;
    }
    if (a.offen?.interesse === "ja" || a.offen?.interesse === "vielleicht") kennzahlen.offenInteresse++;
    for (const [id, n] of Object.entries(a.offen?.anzahl || {})) {
      const o = proOffen[id];
      if (!o || !n) continue;
      o.betriebe++;
      o.azubis += n;
      o.umsatz += offenerPreis(n, e?.offenStaffel);
      for (const m of a.offen?.monate || []) o.monate[m - 1] += n;
    }
    if (a.rahmen?.budget) budget[a.rahmen.budget]++;
    const emp = empfehlungen(a, e);
    for (const x of emp.liste) {
      proAngebot[x.angebotId].anzahl++;
      proAngebot[x.angebotId].summe += x.preis;
    }
    kennzahlen.volumen += emp.paket ? emp.paket.gesamt : emp.summe;
  }

  for (const t of themen) t.schnitt = t.anzahl ? t.summe / t.anzahl : null;
  themen.sort((x, y) => y.punkte - x.punkte || y.bedarf - x.bedarf || (x.schnitt ?? 9) - (y.schnitt ?? 9));
  for (const o of offen) {
    const max = Math.max(...o.monate);
    o.besterMonat = max > 0 ? o.monate.indexOf(max) + 1 : null;
  }
  offen.sort((x, y) => y.azubis - x.azubis);
  angebote.sort((x, y) => y.anzahl - x.anzahl);

  return { kennzahlen, themen, offen, angebote, budget };
}
