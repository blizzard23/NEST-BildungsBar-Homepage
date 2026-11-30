import { NextResponse } from "next/server";
import { sendeMail, mailKonfiguriert, absender, empfaengerTeam } from "@/lib/mailer";
import { clientIp, rateLimitErreicht, spamGrund } from "@/lib/spamSchutz";
import { JG, uhrzeiten, endeVon, heuteBerlin, tagGesperrt, datumLang, berlinZuUtcMs, terminPasst } from "@/lib/jahresgespraech";
import { msKalenderKonfiguriert, belegteZeiten, terminEintragen } from "@/lib/msKalender";

/* Jahresplanungsgespräch: Wunschtermin prüfen und eintragen.

   A) Prüfen – POST { aktion: "pruefen", datum, uhrzeit, hp }
      Gleicht Gespräch + Fahrzeit (je 60 Min davor/danach) mit dem Microsoft-
      Kalender ab (lib/msKalender.js) und trägt NICHTS ein.
      -> { status: "frei" | "belegt" | "unbekannt" }
      "unbekannt": Kalender nicht angebunden oder nicht erreichbar.
      Die Antwort betrifft nur DIESEN Wunsch – keine anderen freien oder
      belegten Zeiten. Ein eigenes Rate-Limit verhindert das Abtasten.

   B) Buchen – POST { datum, uhrzeit, unternehmen, name, email, telefon,
                      adresse, nachricht, anfrage, hp, t }
      Prüft erneut (zwischen Prüfen und Buchen kann jemand anderes gebucht
      haben) und trägt das Gespräch ein. Der Partner bekommt eine Outlook-
      Einladung, das Team eine Info-Mail       -> { status: "gebucht" }
      Inzwischen belegt                        -> 409 { status: "belegt" }
      anfrage: true (Partner möchte einen Vorschlag von uns), Kalender nicht
      eingerichtet oder nicht erreichbar: Wunsch per Mail ans Team, Partner
      bekommt eine Eingangsbestätigung         -> { status: "angefragt" } */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(v, max) {
  return String(v == null ? "" : v).trim().slice(0, max || 300);
}

function antwort(status, daten, http = 200) {
  return NextResponse.json({ ok: http < 300, status, ...daten }, { status: http });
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
    return antwort(await verfuegbarkeit(t), {});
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

  const zurAnfrage = async (hinweis) => {
    try {
      await alsAnfrageMailen(t, hinweis);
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
  if (frei === "belegt") return antwort("belegt", {}, 409);

  // 2) Eintragen + Einladung an den Partner (verschickt Outlook selbst)
  try {
    await terminEintragen(t);
  } catch (e) {
    console.error("Jahresgespräch: Eintragen fehlgeschlagen – " + e.message);
    return zurAnfrage("Der Termin war frei, konnte aber nicht automatisch eingetragen werden – bitte manuell eintragen.");
  }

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
