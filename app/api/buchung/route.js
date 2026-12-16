import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { clientIp, rateLimitErreicht, spamGrund } from "@/lib/spamSchutz";
import { seitenUrl } from "@/lib/veranstaltungMail";
import { whatsappKonfiguriert } from "@/lib/whatsapp";
import { bucheTermin } from "@/lib/terminBuchen";

/* Terminbuchung: speichert die Anfrage in Supabase (Tabelle "buchungen")
   UND verschickt eine E-Mail (lib/terminBuchen.js).
   Gibt ok:true zurück, sobald mindestens eines davon geklappt hat.
   Erwartet zusätzlich hp (Honeypot) und t (Ausfüllzeit in ms) für den
   Spamschutz – siehe lib/spamSchutz. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clean(v, max) { return String(v == null ? "" : v).slice(0, max || 300); }

export async function POST(req) {
  let b;
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "Ungültige Anfrage" }, { status: 400 }); }

  const buchung = {
    standort: clean(b.standort, 60),
    datum: /^\d{4}-\d{2}-\d{2}$/.test(b.datum || "") ? b.datum : null,
    datum_text: clean(b.datumText, 80),
    uhrzeit: clean(b.uhrzeit, 40),
    name: clean(b.name, 120),
    email: clean(b.email, 160),
    telefon: clean(b.telefon, 60),
    schule: clean(b.schule, 160),
    nachricht: clean(b.nachricht, 2000),
  };
  // Freiwillige WhatsApp-Erinnerung (Opt-in im Formular). Nur speichern, wenn
  // eine brauchbare Telefonnummer da ist und WhatsApp überhaupt eingerichtet ist –
  // sonst würden wir in der Bestätigungsmail etwas versprechen, das nicht kommt.
  buchung.whatsapp_erinnerung = b.whatsapp === true && whatsappKonfiguriert() &&
    buchung.telefon.replace(/\D/g, "").length >= 10;
  if (!buchung.name || !buchung.standort || !buchung.uhrzeit) {
    return NextResponse.json({ ok: false, error: "Pflichtfelder fehlen" }, { status: 400 });
  }

  // Spamschutz: Spam still verwerfen (ok:true), damit Bots keine Rückmeldung bekommen.
  // Wichtig auch für die Kapazität – Spam-Buchungen würden sonst echte Plätze blockieren.
  const ip = clientIp(req);
  const grund = rateLimitErreicht("buchung", ip, 3)
    ? "Rate-Limit überschritten"
    : spamGrund({
        honeypot: b.hp,
        ausfuellZeitMs: b.t,
        kurzfelder: [buchung.name, buchung.email, buchung.telefon, buchung.schule],
        text: buchung.nachricht,
      });
  if (grund) {
    console.warn("Buchungs-Spam verworfen (" + grund + ") von " + ip);
    return NextResponse.json({ ok: true, stored: false, mailed: false });
  }

  const ergebnis = await bucheTermin(buchung, { sb: supabaseServer(), admin: supabaseAdmin() }, {
    basis: seitenUrl(req),
    adresse: b.adresse ? clean(b.adresse, 120) : "",
  });
  if (!ergebnis.ok) {
    return NextResponse.json({ ok: false, error: ergebnis.error }, { status: ergebnis.status });
  }
  return NextResponse.json({ ok: true, stored: ergebnis.stored, mailed: ergebnis.mailed });
}
