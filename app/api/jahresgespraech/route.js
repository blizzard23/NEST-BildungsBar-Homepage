import { NextResponse } from "next/server";
import { sendeMail, mailKonfiguriert, absender, empfaengerTeam } from "@/lib/mailer";
import { clientIp, rateLimitErreicht, spamGrund } from "@/lib/spamSchutz";
import {
  JG, uhrzeiten, endeVon, heuteBerlin, tagGesperrt, datumLang, berlinZuUtcMs, terminPasst, alternativen, vorschlagsFenster,
} from "@/lib/jahresgespraech";
import { msKalenderKonfiguriert, belegteZeiten, terminEintragen } from "@/lib/msKalender";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  partnerVerzeichnis, oeffentlicheListe, firmaZuordnen, buchungSpeichern, cockpitGebucht, terminTabelleFehlt,
} from "@/lib/jahresgespraechServer";

/* Jahresplanungsgespräch: Wunschtermin prüfen und eintragen.

   GET – Partnerliste fürs Unternehmen-Dropdown -> { firmen: [{ id, name, alias?, adresse? }] }
      Gleiche Unternehmen wie im Ausbildungscheck und im Vertriebscockpit
      (Bewerbungstool). Ohne Datenbank: leere Liste, das Feld bleibt Freitext.

   A) Prüfen – POST { aktion: "pruefen", datum, uhrzeit, hp }
      Gleicht Gespräch + Fahrzeit (je 60 Min davor/danach) mit dem Microsoft-
      Kalender ab (lib/msKalender.js) und trägt NICHTS ein.
      -> { status: "frei" | "belegt" | "unbekannt", vorschlaege? }
      "unbekannt": Kalender nicht angebunden oder nicht erreichbar.
      Bei "belegt" kommen bis zu 3 freie Alternativen mit
      (vorschlaege: [{ datum, uhrzeit }], Regeln in lib/jahresgespraech.js:
      erst derselbe Tag, dann dieselbe Woche, dann die Folgewochen). Mehr gibt
      die API über die Belegung nicht preis; ein eigenes Rate-Limit verhindert
      das Abtasten.

   B) Buchen – POST { datum, uhrzeit, unternehmen, name, email, telefon,
                      adresse, nachricht, anfrage, hp, t }
      Prüft erneut (zwischen Prüfen und Buchen kann jemand anderes gebucht
      haben) und trägt das Gespräch ein. Der Partner bekommt eine Outlook-
      Einladung, das Team eine Info-Mail       -> { status: "gebucht" }
      Inzwischen belegt                        -> 409 { status: "belegt", vorschlaege }
      anfrage: true (Partner möchte einen Vorschlag von uns), Kalender nicht
      eingerichtet oder nicht erreichbar: Wunsch per Mail ans Team, Partner
      bekommt eine Eingangsbestätigung         -> { status: "angefragt" }
      firmaId (aus dem Dropdown) oder ein eindeutiger Name ordnen die Buchung
      dem Unternehmen zu. Jede Buchung und Anfrage wird in
      jahresgespraech_buchungen gespeichert (Übersicht im Ausbildungscheck);
      eine Buchung setzt im Vertriebscockpit die Stufe "gebucht". */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(v, max) {
  return String(v == null ? "" : v).trim().slice(0, max || 300);
}

function antwort(status, daten, http = 200) {
  return NextResponse.json({ ok: http < 300, status, ...daten }, { status: http });
}

export async function GET() {
  const db = supabaseAdmin();
  let firmen = [];
  if (db) {
    try {
      firmen = oeffentlicheListe(await partnerVerzeichnis(db));
    } catch (e) {
      console.error("Jahresgespräch: Partnerliste nicht ladbar – " + e.message);
    }
  }
  return NextResponse.json(
    { firmen },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600", "X-Robots-Tag": "noindex" } }
  );
}

/* Freie Alternativen zum Wunschtermin (leer, wenn der Kalender nicht antwortet) */
async function vorschlaegeFuer(t) {
  try {
    const { von, bis } = vorschlagsFenster(t.datum);
    return alternativen(await belegteZeiten(von, bis), t, heuteBerlin());
  } catch (e) {
    console.warn("Jahresgespräch: keine Alternativen – " + e.message);
    return [];
  }
}

/* Unternehmen zuordnen: Eintrag aus dem Verzeichnis oder null (nie ein Fehler) */
async function zuordnung(db, t) {
  if (!db) return null;
  try {
    return firmaZuordnen(await partnerVerzeichnis(db), t);
  } catch (e) {
    console.warn("Jahresgespräch: Zuordnung nicht möglich – " + e.message);
    return null;
  }
}

/* Buchung bzw. Anfrage für die Übersicht im Ausbildungscheck merken. Scheitert
   das, steht der Termin trotzdem im Kalender bzw. in der Mail ans Team. */
async function merken(db, t, status, eventId) {
  if (!db) return;
  try {
    await buchungSpeichern(db, t, { status, firma: t.zuordnung?.firma, eventId });
  } catch (e) {
    console.error("Jahresgespräch: Buchung nicht gespeichert" +
      (terminTabelleFehlt(e) ? " – Tabelle fehlt, bitte supabase/jahresgespraech.sql ausführen" : " – " + e.message));
  }
  if (status === "gebucht" && t.zuordnung) {
    try {
      await cockpitGebucht(db, t.zuordnung.firma);
    } catch (e) {
      console.warn("Jahresgespräch: Vertriebscockpit nicht aktualisiert – " + e.message);
    }
  }
}

/* Zeile für die Mails ans Team */
function zuordnungsZeile(t) {
  return t.zuordnung
    ? "Zuordnung: " + t.zuordnung.name + " (im Ausbildungscheck hinterlegt)"
    : "Zuordnung: keine – bitte im Ausbildungscheck unter „Termine“ zuordnen";
}

/* "frei" | "belegt" | "unbekannt" */
async function verfuegbarkeit(t) {
  if (!msKalenderKonfiguriert()) return "unbekannt";
  const beginn = berlinZuUtcMs(t.datum, t.uhrzeit);
  try {
    const belegt = await belegteZeiten(beginn - JG.pufferMin * 60000, beginn + (JG.dauerMin + JG.pufferMin) * 60000);
    return terminPasst(belegt, beginn) ? "frei" : "belegt";
  } catch (e) {
    console.error("Jahresgespräch: Kalenderabgleich fehlgeschlagen – " + e.message);
    return "unbekannt";
  }
}

async function alsAnfrageMailen(t, grund) {
  if (!mailKonfiguriert()) throw new Error("Mailversand ist nicht konfiguriert.");
  const von = absender("NEST BildungsBar");
  const wunsch = datumLang(t.datum) + ", " + t.uhrzeit + "–" + t.ende + " Uhr";

  await sendeMail({
    from: von,
    to: empfaengerTeam(),
    replyTo: t.email,
    subject: "Jahresgespräch – Wunschtermin " + t.unternehmen + " · " + wunsch,
    text: [
      "Neuer Wunschtermin für ein Jahresplanungsgespräch über die Website.",
      "Hinweis: " + grund,
      "Bitte Termin prüfen und dem Partner bestätigen oder einen Vorschlag machen.", "",
      "Wunschtermin: " + wunsch,
      "Mit Fahrzeit geblockt: je " + JG.pufferMin + " Min davor und danach", "",
      "Unternehmen: " + t.unternehmen,
      zuordnungsZeile(t),
      "Ansprechperson: " + t.name,
      "E-Mail: " + t.email,
      "Telefon: " + (t.telefon || "—"),
      "Ort: " + t.adresse, "",
      "Nachricht: " + (t.nachricht || "—"),
    ].join("\n"),
  });

  await sendeMail({
    from: von,
    to: t.email,
    subject: "Dein Wunschtermin für das Jahresplanungsgespräch ist bei uns",
    text: [
      "Hallo " + t.name + ",", "",
      "danke für deinen Wunschtermin für das Jahresplanungsgespräch 2027:", "",
      "📅 " + wunsch,
      "📍 " + t.adresse, "",
      "Wir schauen in unseren Kalender und melden uns in Kürze bei dir – entweder mit der",
      "Bestätigung oder mit einem Terminvorschlag, falls es zu deiner Wunschzeit nicht klappt.", "",
      "Fragen? Antworte einfach auf diese E-Mail.", "",
      "Viele Grüße",
      "Dein NEST-Team",
    ].join("\n"),
  });
}

export async function POST(req) {
  let b;
  try { b = await req.json(); } catch { return antwort("fehler", { error: "Ungültige Anfrage" }, 400); }

  const t = {
    datum: clean(b.datum, 10),
    uhrzeit: clean(b.uhrzeit, 5),
    unternehmen: clean(b.unternehmen, 160),
    name: clean(b.name, 120),
    email: clean(b.email, 160),
    telefon: clean(b.telefon, 60),
    adresse: clean(b.adresse, 200),
    nachricht: clean(b.nachricht, 2000),
    firmaId: clean(b.firmaId, 40),
  };
  t.ende = uhrzeiten().includes(t.uhrzeit) ? endeVon(t.uhrzeit) : "";

  if (tagGesperrt(t.datum, heuteBerlin()) || !t.ende) {
    return antwort("ungueltig", { error: "Dieser Tag oder diese Uhrzeit kann nicht gewählt werden." }, 400);
  }
  const ip = clientIp(req);

  /* ---------- A) Nur prüfen ---------- */
  if (b.aktion === "pruefen") {
    if (String(b.hp || "").trim()) return antwort("unbekannt", {}); // Honeypot: Bots erfahren nichts
    if (rateLimitErreicht("jahresgespraech-pruefen", ip, 15)) {
      return antwort("fehler", { error: "Du hast gerade sehr viele Termine geprüft. Bitte versuch es in ein paar Minuten noch einmal." }, 429);
    }
    const status = await verfuegbarkeit(t);
    return antwort(status, status === "belegt" ? { vorschlaege: await vorschlaegeFuer(t) } : {});
  }

  /* ---------- B) Buchen bzw. als Anfrage schicken ---------- */
  if (!t.unternehmen || !t.name || !EMAIL.test(t.email) || !t.adresse) {
    return antwort("ungueltig", { error: "Bitte Unternehmen, Name, E-Mail und Adresse angeben." }, 400);
  }

  // Spamschutz: Spam still verwerfen (ok:true), damit Bots keine Rückmeldung bekommen.
  const grund = rateLimitErreicht("jahresgespraech", ip, 10)
    ? "Rate-Limit überschritten"
    : spamGrund({
        honeypot: b.hp,
        ausfuellZeitMs: b.t,
        kurzfelder: [t.unternehmen, t.name, t.email, t.telefon, t.adresse],
        text: t.nachricht,
      });
  if (grund) {
    console.warn("Jahresgespräch-Spam verworfen (" + grund + ") von " + ip);
    return antwort("angefragt", {});
  }

  const db = supabaseAdmin();
  t.zuordnung = await zuordnung(db, t);

  const zurAnfrage = async (hinweis) => {
    try {
      await alsAnfrageMailen(t, hinweis);
      await merken(db, t, "angefragt", null);
      return antwort("angefragt", {});
    } catch (e) {
      console.error("Jahresgespräch: Anfrage konnte nicht gemailt werden – " + e.message);
      return antwort("fehler", { error: "Dein Wunschtermin konnte gerade nicht übermittelt werden." }, 502);
    }
  };

  if (b.anfrage === true) return zurAnfrage("Der Partner bittet um einen Terminvorschlag (Wunschzeit war im Kalender belegt).");

  // 1) Erneut abgleichen: Gespräch + Fahrzeit davor und danach
  const frei = await verfuegbarkeit(t);
  if (frei === "unbekannt") {
    return zurAnfrage(msKalenderKonfiguriert()
      ? "Der Kalender war beim Abgleich nicht erreichbar – bitte manuell prüfen."
      : "Microsoft-Kalender ist nicht angebunden – bitte manuell prüfen und eintragen.");
  }
  if (frei === "belegt") return antwort("belegt", { vorschlaege: await vorschlaegeFuer(t) }, 409);

  // 2) Eintragen + Einladung an den Partner (verschickt Outlook selbst)
  let eventId = null;
  try {
    eventId = await terminEintragen(t);
  } catch (e) {
    console.error("Jahresgespräch: Eintragen fehlgeschlagen – " + e.message);
    return zurAnfrage("Der Termin war frei, konnte aber nicht automatisch eingetragen werden – bitte manuell eintragen.");
  }

  await merken(db, t, "gebucht", eventId);

  // 3) Info ans Team (optional – der Termin steht auch ohne diese Mail im Kalender)
  if (mailKonfiguriert()) {
    try {
      await sendeMail({
        from: absender("NEST BildungsBar"),
        to: empfaengerTeam(),
        replyTo: t.email,
        subject: "Jahresgespräch gebucht – " + t.unternehmen + " · " + datumLang(t.datum) + ", " + t.uhrzeit + " Uhr",
        text: [
          "Ein Partner hat sein Jahresplanungsgespräch gebucht. Der Termin steht im Kalender,",
          "die Outlook-Einladung ist raus, Fahrzeit davor und danach ist geblockt.", "",
          "Termin: " + datumLang(t.datum) + ", " + t.uhrzeit + "–" + t.ende + " Uhr",
          "Unternehmen: " + t.unternehmen,
          zuordnungsZeile(t),
          "Ansprechperson: " + t.name,
          "E-Mail: " + t.email,
          "Telefon: " + (t.telefon || "—"),
          "Ort: " + t.adresse, "",
          "Nachricht: " + (t.nachricht || "—"),
        ].join("\n"),
      });
    } catch (e) {
      console.warn("Jahresgespräch: Team-Info nicht verschickt – " + e.message);
    }
  }

  return antwort("gebucht", {});
}
