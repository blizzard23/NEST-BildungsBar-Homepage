import { NextResponse } from "next/server";
import { sendeMail, mailKonfiguriert, absender, empfaengerTeam } from "@/lib/mailer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { clientIp, rateLimitErreicht, spamGrund } from "@/lib/spamSchutz";
import { seitenUrl } from "@/lib/veranstaltungMail";
import { wartelisteBestaetigungsMail, wartelisteTeamMail } from "@/lib/terminMail";
import { STANDORTE } from "@/lib/terminRegeln";
import { trageEin, wartelisteAbmeldeLink, normEmail } from "@/lib/warteliste";
import { whatsappWartelisteKonfiguriert } from "@/lib/whatsapp";

/* Auf die Warteliste setzen (Anfrageformular auf /terminbuchung).
   POST { standorte[], name, email, telefon, whatsapp, nachricht, hp, t }
   Siehe lib/warteliste.js. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IST_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function clean(v, max) { return String(v == null ? "" : v).replace(/\s+$/g, "").trim().slice(0, max); }
function antwort(daten, status = 200) {
  return NextResponse.json(daten, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req) {
  let b;
  try { b = await req.json(); } catch { return antwort({ ok: false, error: "Ungültige Anfrage" }, 400); }

  const standorte = STANDORTE.filter((o) => Array.isArray(b.standorte) && b.standorte.includes(o));
  const daten = {
    standorte,
    name: clean(b.name, 120),
    email: normEmail(clean(b.email, 160)),
    telefon: clean(b.telefon, 60) || null,
    schule: clean(b.schule, 160) || null,
    nachricht: clean(b.nachricht, 4000) || null,
  };
  // WhatsApp nur mit Einwilligung, brauchbarer Nummer und eingerichtetem Template
  daten.whatsapp = b.whatsapp === true && whatsappWartelisteKonfiguriert() &&
    String(daten.telefon || "").replace(/\D/g, "").length >= 10;

  if (!daten.name || !IST_EMAIL.test(daten.email)) {
    return antwort({ ok: false, error: "Bitte gib deinen Namen und eine gültige E-Mail-Adresse an." }, 400);
  }
  if (!standorte.length) {
    return antwort({ ok: false, error: "Bitte wähl mindestens einen Standort aus." }, 400);
  }

  // Spam still verwerfen (ok:true), damit Bots keine Rückmeldung bekommen
  const ip = clientIp(req);
  const grund = rateLimitErreicht("warteliste", ip, 3)
    ? "Rate-Limit überschritten"
    : spamGrund({ honeypot: b.hp, ausfuellZeitMs: b.t, kurzfelder: [daten.name, daten.email, daten.telefon], text: daten.nachricht || "" });
  if (grund) {
    console.warn("Warteliste-Spam verworfen (" + grund + ") von " + ip);
    return antwort({ ok: true, standorte });
  }

  const admin = supabaseAdmin();
  if (!admin) return antwort({ ok: false, error: "Die Warteliste ist gerade nicht erreichbar. Bitte schick uns stattdessen eine Anfrage." }, 503);

  let ergebnis;
  try {
    ergebnis = await trageEin(admin, daten);
  } catch (e) {
    console.error("Warteliste: Eintrag nicht gespeichert –", e?.message || e);
    return antwort({ ok: false, error: "Das Eintragen hat gerade nicht geklappt. Bitte probier es gleich noch einmal oder schick uns eine Anfrage." }, 502);
  }
  const { eintrag, aktualisiert } = ergebnis;

  let mailed = false;
  if (mailKonfiguriert()) {
    const von = absender("NEST BildungsBar");
    const basis = seitenUrl(req);
    try {
      const m = wartelisteBestaetigungsMail({
        eintrag, basis, abmelden: wartelisteAbmeldeLink(basis, eintrag.token), gueltigBis: eintrag.gueltig_bis,
      });
      await sendeMail({ from: von, to: eintrag.email, replyTo: empfaengerTeam(), subject: m.subject, text: m.text, html: m.html });
      mailed = true;
    } catch (e) { console.error("Warteliste: Bestätigung fehlgeschlagen –", e?.message || e); }
    try {
      const t = wartelisteTeamMail({ eintrag, aktualisiert });
      await sendeMail({ from: von, to: empfaengerTeam(), replyTo: eintrag.email, subject: t.subject, text: t.text });
    } catch (e) { console.error("Warteliste: Team-Mail fehlgeschlagen –", e?.message || e); }
  }

  return antwort({ ok: true, aktualisiert, mailed, standorte: eintrag.standorte, whatsapp: eintrag.whatsapp, gueltig_bis: eintrag.gueltig_bis });
}
