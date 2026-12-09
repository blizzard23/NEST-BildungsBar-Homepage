import { antwort, bewerbungstoolFirmen, datenbank, wache } from "@/lib/vertrieb";
import { JAHR, MONATE_LANG, empfehlungen, euro } from "@/lib/ausbildungscheck";
import { ladeCheck, ladeEinstellungen, tabelleFehlt } from "@/lib/ausbildungscheckServer";

/* Angebotsentwurf in Lexoffice (Lexware Office) aus den Empfehlungen eines Checks.
   POST { id }  legt einen ENTWURF an (nicht finalisiert, nicht versendet).
   Braucht LEXOFFICE_API_KEY (Lexoffice: Einstellungen -> Öffentliche API).
   LEXOFFICE_API_URL überschreibt die Basisadresse, falls Lexware sie ändert. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASIS = (process.env.LEXOFFICE_API_URL || "https://api.lexware.io").replace(/\/$/, "");
const APP = (process.env.LEXOFFICE_APP_URL || "https://app.lexoffice.de").replace(/\/$/, "");

async function lexoffice(pfad, optionen = {}) {
  const res = await fetch(`${BASIS}${pfad}`, {
    ...optionen,
    headers: {
      Authorization: `Bearer ${process.env.LEXOFFICE_API_KEY}`,
      Accept: "application/json",
      ...(optionen.body ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
  });
  const daten = await res.json().catch(() => ({}));
  if (!res.ok) {
    const details = Array.isArray(daten?.IssueList) ? daten.IssueList.map((i) => `${i.source || ""} ${i.i18nKey || i.type || ""}`.trim()).join(", ") : daten?.message;
    throw new Error(`Lexoffice ${res.status}${details ? `: ${details}` : ""}`);
  }
  return daten;
}

/* Vorhandenen Kunden mit genau diesem Firmennamen nutzen, sonst einmalige Adresse */
async function adresse(firmaName) {
  if (firmaName.length >= 3) {
    try {
      const q = new URLSearchParams({ name: firmaName, customer: "true", size: "25" });
      const seite = await lexoffice(`/v1/contacts?${q}`);
      const treffer = (seite?.content || []).filter(
        (k) => (k.company?.name || "").trim().toLowerCase() === firmaName.trim().toLowerCase()
      );
      if (treffer.length === 1) return { address: { contactId: treffer[0].id }, kontaktGefunden: true };
    } catch (err) {
      console.error("/api/ausbildungscheck/lexoffice: Kontaktsuche –", err.message);
    }
  }
  return { address: { name: firmaName, countryCode: "DE" }, kontaktGefunden: false };
}

const tage = (n) => new Date(Date.now() + n * 864e5).toISOString();

function positionen(emp, e) {
  const steuer = Number(e.mwst) || 0;
  const zeilen = [];
  const posten = (name, beschreibung, menge, einheit, netto, rabatt = 0) =>
    zeilen.push({
      type: "custom",
      name: name.slice(0, 255),
      description: beschreibung.slice(0, 2000),
      quantity: menge,
      unitName: einheit,
      unitPrice: { currency: "EUR", netAmount: Math.round(netto * 100) / 100, taxRatePercentage: steuer },
      discountPercentage: rabatt,
    });

  for (const x of emp.liste) {
    const zeitraum = `Zeitraum: ${x.zeitraum}`;
    if (x.inklusive) {
      zeilen.push({ type: "text", name: `${x.titel} ${JAHR} (in der Partnerschaft enthalten)`, description: `${x.text} ${zeitraum}` });
      continue;
    }
    if (x.format === "offen") {
      const n = Math.max(1, x.teilnehmende);
      const [p1, p2, p3] = e.offenStaffel;
      const basis = `${x.text} Offener Termin gemeinsam mit Azubis anderer Betriebe. ${zeitraum}`;
      posten(`${x.titel} – offener Termin, 1. Azubi`, basis, 1, "Teilnahme", p1);
      if (n >= 2) posten(`${x.titel} – offener Termin, 2. Azubi`, "", 1, "Teilnahme", p2);
      if (n >= 3) posten(`${x.titel} – offener Termin, ab dem 3. Azubi`, "", n - 2, "Teilnahme", p3);
      continue;
    }
    const rabatt = emp.paket?.ids.includes(x.angebotId) ? emp.paket.prozent : 0;
    const wer = x.zielgruppe === "ausbildende" ? "Ausbildende" : "Azubis";
    const tn = x.teilnehmende ? ` Für bis zu ${x.teilnehmende} ${wer}.` : "";
    posten(
      x.angebotId === "explore" ? `${x.titel} – weiterer Termin ${JAHR}` : `${x.titel} – Workshop im Betrieb`,
      `${x.text}${tn} ${zeitraum}${rabatt ? ` · Paketpreis (−${rabatt} %)` : ""}`,
      1,
      x.angebotId === "explore" ? "Termin" : "Workshop",
      x.preis,
      rabatt
    );
  }
  return zeilen;
}

export async function POST(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;
  if (!process.env.LEXOFFICE_API_KEY) {
    return antwort({ error: "Lexoffice ist noch nicht verbunden (LEXOFFICE_API_KEY fehlt in Vercel).", code: "NICHT_VERBUNDEN" }, 503);
  }
  let body = {};
  try {
    body = await req.json();
  } catch {}

  const db = datenbank();
  try {
    const check = await ladeCheck(db, body.id);
    if (!check) return antwort({ error: "Gespräch nicht gefunden" }, 404);
    if (check.lexoffice_id && body.neu !== true) {
      return antwort({ error: "Für dieses Gespräch gibt es schon einen Angebotsentwurf.", code: "SCHON_ANGELEGT", lexofficeId: check.lexoffice_id }, 409);
    }

    const [bt, e] = await Promise.all([bewerbungstoolFirmen(db), ladeEinstellungen(db)]);
    const firmaName = bt.firmen.get(check.firma)?.name || check.firma;
    const emp = empfehlungen(check.antworten, e);
    if (!emp.liste.length) return antwort({ error: "Es gibt noch keine Empfehlung für ein Angebot." }, 400);
    const ohnePreis = emp.liste.filter((x) => x.preisFehlt);
    if (ohnePreis.length) {
      return antwort({ error: `Preis fehlt für: ${ohnePreis.map((x) => x.titel).join(", ")}. Bitte unter „Einstellungen“ eintragen.` }, 400);
    }

    const { address, kontaktGefunden } = await adresse(firmaName);
    const a = check.antworten || {};
    const ansprech = a.meta?.name ? ` mit ${a.meta.name}` : "";
    const datum = a.meta?.datum ? ` am ${new Date(a.meta.datum).toLocaleDateString("de-DE")}` : "";
    const startHinweis = a.flags?.startMonat ? ` Ausbildungsstart: ${MONATE_LANG[a.flags.startMonat - 1]} ${JAHR}.` : "";

    const angebot = {
      voucherDate: tage(0),
      expirationDate: tage(Number(e.gueltigTage) || 30),
      address,
      lineItems: positionen(emp, e),
      totalPrice: { currency: "EUR" },
      taxConditions: { taxType: "net" },
      title: `Angebot Ausbildungscheck ${JAHR}`,
      introduction: `Vielen Dank für das Gespräch zum Ausbildungscheck ${JAHR}${ansprech}${datum}. Wie besprochen schlagen wir für euer Ausbildungsjahr ${JAHR} folgende Bausteine vor.${startHinweis}${emp.paket ? ` Als Paket gebucht: ${euro(emp.paket.preis)} statt ${euro(emp.paket.basis)}.` : ""}`,
      remark: `${e.hinweis || ""} Termine stimmen wir gemeinsam mit euch ab.`.trim(),
    };

    const ergebnis = await lexoffice("/v1/quotations", { method: "POST", body: JSON.stringify(angebot) });
    const { data, error } = await db
      .from("ausbildungscheck")
      .update({ lexoffice_id: ergebnis.id, lexoffice_am: new Date().toISOString() })
      .eq("id", check.id)
      .select()
      .single();
    if (error) throw error;

    return antwort({
      ok: true,
      check: data,
      lexofficeId: ergebnis.id,
      link: `${APP}/permalink/quotations/edit/${ergebnis.id}`,
      kontaktGefunden,
    });
  } catch (err) {
    console.error("/api/ausbildungscheck/lexoffice:", err?.message || err);
    if (tabelleFehlt(err)) return antwort({ error: "Die Tabelle fehlt noch: bitte supabase/ausbildungscheck.sql ausführen." }, 500);
    return antwort({ error: `Angebot nicht angelegt. ${err?.message || ""}`.trim() }, 502);
  }
}
