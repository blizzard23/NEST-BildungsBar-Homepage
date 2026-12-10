import { antwort, bewerbungstoolFirmen, datenbank, wache } from "@/lib/vertrieb";
import { JAHR, bereinigen } from "@/lib/ausbildungscheck";
import { integrationen, ladeCheck, ladeEinstellungen, tabelleFehlt } from "@/lib/ausbildungscheckServer";
import { ladeTermine } from "@/lib/jahresgespraechServer";

/* Ausbildungscheck (nur mit Login, gleiches Team-Passwort wie das Vertriebscockpit).
   GET     Firmen aus dem Bewerbungstool + alle Checks des Jahres + Einstellungen
           + über /jahresgespraech gebuchte bzw. angefragte Termine
   POST    { firma }                    legt den Check für dieses Jahr an (oder liefert den vorhandenen)
   PATCH   { id, antworten?, status? }  speichert Antworten bzw. schließt ab / öffnet wieder
   DELETE  { id }                       verwirft einen Check */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

const fehler = (err, text) => {
  console.error("/api/ausbildungscheck:", text, "–", err?.message || err);
  if (tabelleFehlt(err)) {
    return antwort({ error: "Die Tabelle fehlt noch: bitte supabase/ausbildungscheck.sql in Supabase ausführen.", code: "TABELLE_FEHLT" }, 500);
  }
  return antwort({ error: text }, 500);
};

async function koerper(req) {
  try {
    return (await req.json()) || {};
  } catch {
    return {};
  }
}

export async function GET(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;
  const db = datenbank();
  try {
    const [bt, checks, einstellungen, termine] = await Promise.all([
      bewerbungstoolFirmen(db),
      db.from("ausbildungscheck").select("*").eq("jahr", JAHR),
      ladeEinstellungen(db),
      // Termine sind eine Zugabe: Fehler hier dürfen die Übersicht nicht blockieren
      ladeTermine(db).catch((err) => {
        console.error("/api/ausbildungscheck: Termine nicht ladbar –", err?.message || err);
        return { termine: [], fehlt: false, fehler: true };
      }),
    ]);
    if (checks.error) throw checks.error;

    const firmen = [];
    for (const [firma, info] of bt.firmen) {
      firmen.push({ firma, name: info.name, ort: info.ort, kontakt: info.kontakt, email: info.email });
    }
    firmen.sort((a, b) => a.name.localeCompare(b.name, "de"));
    // Checks zu Firmen, die nicht mehr im Bewerbungstool stehen, bleiben gespeichert, werden aber nicht gezeigt
    const aktiv = new Set(firmen.map((f) => f.firma));

    return antwort({
      jahr: JAHR,
      firmen,
      checks: checks.data.filter((c) => aktiv.has(c.firma)),
      einstellungen,
      termine: termine.termine,
      termineHinweis: termine.fehlt
        ? "Gebuchte Termine können noch nicht angezeigt werden: bitte supabase/jahresgespraech.sql in Supabase ausführen."
        : termine.fehler ? "Die gebuchten Termine konnten gerade nicht geladen werden." : "",
      integrationen: integrationen(),
      abgerufen: new Date().toISOString(),
    });
  } catch (err) {
    return fehler(err, "Die Daten konnten nicht geladen werden.");
  }
}

export async function POST(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;
  const body = await koerper(req);
  const firma = typeof body.firma === "string" ? body.firma.trim() : "";
  if (!firma || firma.length > 200) return antwort({ error: "Unternehmen fehlt" }, 400);

  const db = datenbank();
  try {
    const bt = await bewerbungstoolFirmen(db);
    if (!bt.firmen.has(firma)) return antwort({ error: "Dieses Unternehmen steht nicht (mehr) im Bewerbungstool." }, 404);

    const vorhanden = await db.from("ausbildungscheck").select("*").eq("firma", firma).eq("jahr", JAHR).maybeSingle();
    if (vorhanden.error) throw vorhanden.error;
    if (vorhanden.data) return antwort({ ok: true, check: vorhanden.data });

    const antworten = bereinigen(body.antworten);
    const { data, error } = await db
      .from("ausbildungscheck")
      .insert({ firma, jahr: JAHR, antworten })
      .select()
      .single();
    if (error) {
      // gleichzeitig von jemand anderem angelegt: vorhandenen liefern
      if (error.code === "23505") {
        const nochmal = await db.from("ausbildungscheck").select("*").eq("firma", firma).eq("jahr", JAHR).single();
        if (!nochmal.error) return antwort({ ok: true, check: nochmal.data });
      }
      throw error;
    }
    return antwort({ ok: true, check: data });
  } catch (err) {
    return fehler(err, "Das Gespräch konnte nicht angelegt werden.");
  }
}

export async function PATCH(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;
  const body = await koerper(req);
  const db = datenbank();
  try {
    const check = await ladeCheck(db, body.id);
    if (!check) return antwort({ error: "Gespräch nicht gefunden" }, 404);

    const neu = {};
    if (body.antworten !== undefined) neu.antworten = bereinigen(body.antworten);
    if (body.status !== undefined) {
      if (!["entwurf", "abgeschlossen"].includes(body.status)) return antwort({ error: "Ungültiger Status" }, 400);
      neu.status = body.status;
      neu.abgeschlossen_am = body.status === "abgeschlossen" ? new Date().toISOString() : null;
    }
    if (!Object.keys(neu).length) return antwort({ error: "Nichts zu speichern" }, 400);

    const { data, error } = await db.from("ausbildungscheck").update(neu).eq("id", check.id).select().single();
    if (error) throw error;

    // Abgeschlossen: im Vertriebscockpit als „Gespräch geführt“ markieren
    if (neu.status === "abgeschlossen") {
      const { error: vcFehler } = await db
        .from("vertrieb_partner")
        .upsert({ firma: check.firma, gespraech: "geführt" }, { onConflict: "firma" });
      if (vcFehler) console.error("/api/ausbildungscheck: Cockpit nicht aktualisiert –", vcFehler.message);
    }
    return antwort({ ok: true, check: data });
  } catch (err) {
    return fehler(err, "Nicht gespeichert.");
  }
}

export async function DELETE(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;
  const body = await koerper(req);
  const db = datenbank();
  try {
    const check = await ladeCheck(db, body.id);
    if (!check) return antwort({ ok: true });
    const { error } = await db.from("ausbildungscheck").delete().eq("id", check.id);
    if (error) throw error;
    return antwort({ ok: true });
  } catch (err) {
    return fehler(err, "Nicht gelöscht.");
  }
}
