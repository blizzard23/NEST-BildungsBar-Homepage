import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { supabaseServer } from "@/lib/supabaseServer";
import { clientIp, rateLimitErreicht } from "@/lib/spamSchutz";
import { seitenUrl } from "@/lib/veranstaltungMail";
import { heuteBerlin, plusTage, freiePlaetze } from "@/lib/terminRegeln";
import { bucheTermin } from "@/lib/terminBuchen";
import { IST_UUID, ladeHinweis, freierTermin } from "@/lib/warteliste";
import { whatsappKonfiguriert } from "@/lib/whatsapp";

/* Termin aus einem Warteliste-Hinweis buchen (Button „Jetzt Termin buchen“
   in Mail und WhatsApp → /warteliste/termin/<hinweis-id>).
   GET  ?id=<hinweis-id>  -> Termin + ob er noch frei ist (ändert nichts)
   POST { id }            -> verbindlich buchen, mit den Angaben aus dem
                             Warteliste-Eintrag (Name, E-Mail, Telefon)
   Zweistufig, weil Mail-Scanner und Link-Vorschauen Links vorab öffnen.
   An den Browser gehen nur Termin, Vorname und Status. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function antwort(daten, status = 200) {
  return NextResponse.json(daten, { status, headers: { "Cache-Control": "no-store" } });
}
const KEIN_EINTRAG = "Zu diesem Link gibt es keinen freien Termin (mehr).";

async function status(admin, hinweis) {
  const datum = String(hinweis.datum).slice(0, 10);
  const vorbei = datum < plusTage(heuteBerlin(), 1);
  const frei = vorbei ? 0 : await freiePlaetze({ admin, sb: supabaseServer() }, hinweis.standort, datum);
  return { datum, vorbei, frei: frei === null ? true : frei > 0 };
}

export async function GET(req) {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!IST_UUID.test(id)) return antwort({ ok: false, error: "Dieser Link ist unvollständig." }, 400);
  const admin = supabaseAdmin();
  if (!admin) return antwort({ ok: false, error: "Backend nicht verbunden" }, 503);
  try {
    const r = await ladeHinweis(admin, id);
    if (!r) return antwort({ ok: false, error: KEIN_EINTRAG }, 404);
    const s = await status(admin, r.hinweis);
    const t = freierTermin(r.hinweis.standort, s.datum);
    return antwort({
      ok: true,
      standort: t.standort, datum: t.datum, datum_text: t.datum_text, uhrzeit: t.uhrzeit,
      vorname: String(r.eintrag.name || "").trim().split(/\s+/)[0] || "",
      gebucht: !!r.hinweis.gebucht_am,
      vorbei: s.vorbei,
      frei: s.frei,
    });
  } catch (e) {
    console.error("Warteliste buchen (GET):", e?.message || e);
    return antwort({ ok: false, error: "Der Termin konnte gerade nicht geladen werden." }, 502);
  }
}

export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return antwort({ ok: false, error: "Ungültige Anfrage" }, 400); }
  const id = String(body?.id || "");
  if (!IST_UUID.test(id)) return antwort({ ok: false, error: "Dieser Link ist unvollständig." }, 400);
  if (rateLimitErreicht("warteliste-buchen", clientIp(req), 10)) {
    return antwort({ ok: false, error: "Zu viele Versuche. Bitte probier es in ein paar Minuten noch einmal." }, 429);
  }
  const admin = supabaseAdmin();
  if (!admin) return antwort({ ok: false, error: "Backend nicht verbunden" }, 503);

  let r;
  try { r = await ladeHinweis(admin, id); } catch (e) {
    console.error("Warteliste buchen (laden):", e?.message || e);
    return antwort({ ok: false, error: "Die Buchung hat gerade nicht geklappt. Bitte probier es gleich noch einmal." }, 502);
  }
  if (!r) return antwort({ ok: false, error: KEIN_EINTRAG }, 404);
  const { hinweis, eintrag } = r;
  if (hinweis.gebucht_am) return antwort({ ok: true, schon: true });

  const datum = String(hinweis.datum).slice(0, 10);
  if (datum < plusTage(heuteBerlin(), 1)) {
    return antwort({ ok: false, vorbei: true, error: "Dieser Termin kann nicht mehr gebucht werden." }, 409);
  }

  // Hinweis für diesen Aufruf beanspruchen: Ein Doppelklick oder ein zweiter
  // Tab bucht nicht zweimal.
  const jetzt = new Date().toISOString();
  const { data: meins } = await admin
    .from("warteliste_hinweise").update({ gebucht_am: jetzt })
    .eq("id", hinweis.id).is("gebucht_am", null).select("id");
  if (!meins || !meins.length) return antwort({ ok: true, schon: true });

  const termin = freierTermin(hinweis.standort, datum);
  const telefon = String(eintrag.telefon || "");
  const ergebnis = await bucheTermin({
    ...termin,
    name: eintrag.name,
    email: eintrag.email,
    telefon,
    schule: eintrag.schule || "",
    nachricht: ["Über die Warteliste gebucht.", eintrag.nachricht].filter(Boolean).join("\n\n").slice(0, 2000),
    whatsapp_erinnerung: eintrag.whatsapp === true && whatsappKonfiguriert() && telefon.replace(/\D/g, "").length >= 10,
  }, { sb: supabaseServer(), admin }, {
    basis: seitenUrl(req),
    warteliste: { eintragId: eintrag.id },
  });

  if (!ergebnis.ok) {
    // Platz nicht bekommen: Hinweis wieder freigeben, Eintrag bleibt aktiv
    await admin.from("warteliste_hinweise").update({ gebucht_am: null }).eq("id", hinweis.id);
    if (ergebnis.error === "ausgebucht") {
      return antwort({ ok: false, vergeben: true, error: "Schade – dieser Platz ist schon vergeben." }, 409);
    }
    return antwort({ ok: false, error: "Die Buchung hat gerade nicht geklappt. Bitte probier es gleich noch einmal." }, ergebnis.status || 502);
  }
  return antwort({ ok: true, schon: false, mailed: ergebnis.mailed, whatsapp: !!ergebnis.buchung.whatsapp_erinnerung });
}
