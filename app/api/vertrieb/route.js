import { antwort, bewerbungstoolFirmen, datenbank, feldWert, wache, ZIELE_STANDARD } from "@/lib/vertrieb";

/* Vertriebscockpit-Daten (nur mit Login).
   GET    Firmenliste aus dem Bewerbungstool + Vertriebsdaten + Ziele
   PATCH  { firma, feld, wert }  ändert genau ein Feld (legt die Zeile bei Bedarf an)
   DELETE ?firma=…               entfernt ein Unternehmen, das es nur im Cockpit gibt */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

const fehler = (err, text) => {
  console.error("/api/vertrieb:", text, "–", err?.message || err);
  return antwort({ error: text }, 500);
};

export async function GET(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;
  const db = datenbank();

  try {
    const [bt, partner, ziele] = await Promise.all([
      bewerbungstoolFirmen(db),
      db.from("vertrieb_partner").select("*"),
      db.from("vertrieb_einstellungen").select("wert").eq("schluessel", "ziele").maybeSingle(),
    ]);
    if (partner.error) throw partner.error;
    if (ziele.error) throw ziele.error;

    const zeilen = new Map(partner.data.map((p) => [p.firma, p]));
    const firmen = [];
    for (const [firma, info] of bt.firmen) {
      firmen.push({ ...(zeilen.get(firma) || {}), firma, bt: info, hatDaten: zeilen.has(firma) });
    }
    for (const p of partner.data) {
      if (!bt.firmen.has(p.firma)) firmen.push({ ...p, bt: null, hatDaten: true });
    }

    return antwort({
      firmen,
      ziele: { ...ZIELE_STANDARD, ...(ziele.data?.wert || {}) },
      stand: {
        bewerbungstool: bt.aktualisiert,
        basisVorhanden: bt.basisVorhanden,
        abgerufen: new Date().toISOString(),
      },
    });
  } catch (err) {
    return fehler(err, "Die Daten konnten nicht geladen werden.");
  }
}

async function firmaBekannt(db, firma) {
  const bt = await bewerbungstoolFirmen(db);
  if (bt.firmen.has(firma)) return { bekannt: true, imBewerbungstool: true };
  const { data, error } = await db.from("vertrieb_partner").select("firma").eq("firma", firma).maybeSingle();
  if (error) throw error;
  return { bekannt: Boolean(data), imBewerbungstool: false };
}

export async function PATCH(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;

  let body = {};
  try {
    body = await req.json();
  } catch {}
  const firma = typeof body.firma === "string" ? body.firma.trim() : "";
  if (!firma || firma.length > 200) return antwort({ error: "Unternehmen fehlt" }, 400);

  const { wert, fehler: ungueltig } = feldWert(body.feld, body.wert);
  if (ungueltig) return antwort({ error: ungueltig }, 400);

  const db = datenbank();
  try {
    const { bekannt } = await firmaBekannt(db, firma);
    if (!bekannt) return antwort({ error: "Dieses Unternehmen gibt es nicht (mehr)." }, 404);

    // Upsert mit nur einer Spalte: Andere Felder bleiben unangetastet, auch
    // wenn gleichzeitig jemand anderes am selben Unternehmen arbeitet.
    const { data, error } = await db
      .from("vertrieb_partner")
      .upsert({ firma, [body.feld]: wert }, { onConflict: "firma" })
      .select()
      .single();
    if (error) throw error;
    return antwort({ ok: true, zeile: data });
  } catch (err) {
    return fehler(err, "Nicht gespeichert.");
  }
}

export async function DELETE(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;

  const firma = (new URL(req.url).searchParams.get("firma") || "").trim();
  if (!firma) return antwort({ error: "Unternehmen fehlt" }, 400);

  const db = datenbank();
  try {
    const { imBewerbungstool } = await firmaBekannt(db, firma);
    if (imBewerbungstool) {
      return antwort({ error: "Unternehmen aus dem Bewerbungstool werden dort verwaltet." }, 409);
    }
    const { error } = await db.from("vertrieb_partner").delete().eq("firma", firma);
    if (error) throw error;
    return antwort({ ok: true });
  } catch (err) {
    return fehler(err, "Löschen fehlgeschlagen.");
  }
}
