import { antwort, bewerbungstoolFirmen, datenbank, wache } from "@/lib/vertrieb";
import { partnerStand } from "@/lib/ausbildungscheckPartner";

/* Ausbildungscheck: Stand der Partnerschaft für den Rückblick (nur mit Login).
   GET ?firma=<Name im Bewerbungstool>
     -> { nestplay: { konten, spiele, live, entwuerfe, runden, spieler, … },
          portal:   { status, logins, unzugeordnet, … }, abgerufen } */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

export async function GET(req) {
  const gesperrt = wache(req);
  if (gesperrt) return gesperrt;
  const firma = (new URL(req.url).searchParams.get("firma") || "").trim();
  if (!firma || firma.length > 200) return antwort({ error: "Unternehmen fehlt" }, 400);

  const db = datenbank();
  let name = firma;
  try {
    const bt = await bewerbungstoolFirmen(db);
    name = bt.firmen.get(firma)?.name || firma;
  } catch (err) {
    console.error("/api/ausbildungscheck/partner: Bewerbungstool –", err?.message || err);
  }
  return antwort(await partnerStand(db, { firma, name }));
}
