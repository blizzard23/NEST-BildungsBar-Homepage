import { createClient } from "@supabase/supabase-js";
import { firmenSchluessel } from "@/lib/firmenName";

/* =========================================================
   Ausbildungscheck – Stand der Partnerschaft für den Rückblick.
   Nur serverseitig (Service-Role für Portal-Logins).

   NESTplay (eigenes Supabase-Projekt, nur lesen, öffentlicher anon-Key):
     profiles  Kundenkonten der Unternehmen (id = games.user_id)
     games     Spiele, game_status „Live“ = online, sonst Entwurf
     game_sessions + players  gespielte Runden und Mitspielende

   Partner-Portal (dieses Supabase-Projekt):
     partner_firmen  Partnerunternehmen, verknüpft mit dem Vertriebscockpit
                     (vertrieb_firma) und dem NESTplay-Konto (nestplay_ref)
     partner_konten  welcher Login zu welchem Partnerunternehmen gehört
     auth.users      E-Mail, letzte Anmeldung; user_metadata.firma ist der
                     bei der Registrierung eingegebene Firmenname

   Zuordnung: zuerst über die Verknüpfungen (vertrieb_firma, nestplay_ref),
   dann über den Firmennamen in Vergleichsform (firmenSchluessel). So werden
   auch weitere Konten derselben Firma auf NESTplay gefunden.
   ========================================================= */

const NESTPLAY_URL = (process.env.NEXT_PUBLIC_NESTPLAY_URL || "https://nest-play.de").replace(/\/+$/, "");
const ADMIN_MAIL = "info@nest-bildungsbar.de";
const MAX_SPIELE = 60;

function nestplayDb() {
  const url = process.env.NEXT_PUBLIC_NESTPLAY_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_NESTPLAY_SUPABASE_ANON_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
}

const istLive = (status) => String(status || "").trim().toLowerCase() === "live";
const spaeter = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

/* Partnerunternehmen im Portal zu dieser Firma (Cockpit-Verknüpfung vor Name) */
async function partnerFirma(db, firma, schluessel) {
  const { data, error } = await db.from("partner_firmen").select("id,name,vertrieb_firma,nestplay_ref,aktiv");
  if (error) throw error;
  return (
    data.find((pf) => pf.vertrieb_firma === firma) ||
    data.find((pf) => schluessel.has(firmenSchluessel(pf.name)) || schluessel.has(firmenSchluessel(pf.vertrieb_firma))) ||
    null
  );
}

/* Alle Logins (wenige Dutzend). Seitenweise, damit nichts verloren geht. */
async function alleLogins(db) {
  const out = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const users = data?.users || [];
    out.push(...users);
    if (users.length < 1000) break;
  }
  return out;
}

async function portalStand(db, pf, schluessel) {
  const [konten, logins] = await Promise.all([
    db.from("partner_konten").select("user_id,firma_id,geprueft"),
    alleLogins(db),
  ]);
  if (konten.error) throw konten.error;
  const kontoVon = new Map(konten.data.map((k) => [k.user_id, k]));
  const person = (u, k) => ({
    email: u.email || "",
    seit: u.created_at || null,
    zuletzt: u.last_sign_in_at || null,
    bestaetigt: Boolean(u.email_confirmed_at || u.confirmed_at),
    geprueft: k ? Boolean(k.geprueft) : false,
  });

  const zugeordnet = [];
  const unzugeordnet = [];
  for (const u of logins) {
    if ((u.email || "").toLowerCase() === ADMIN_MAIL) continue;
    const k = kontoVon.get(u.id);
    if (pf && k?.firma_id === pf.id) {
      zugeordnet.push(person(u, k));
    } else if (!k?.firma_id && schluessel.has(firmenSchluessel(u.user_metadata?.firma))) {
      // Registriert, aber noch keinem Partnerunternehmen zugeordnet
      unzugeordnet.push({ ...person(u, k), firma: String(u.user_metadata?.firma || "") });
    }
  }
  // Wer sich zuletzt angemeldet hat, steht oben; nie angemeldete Logins am Ende
  const nachZuletzt = (a, b) =>
    Number(Boolean(b.zuletzt)) - Number(Boolean(a.zuletzt)) ||
    String(b.zuletzt || b.seit || "").localeCompare(String(a.zuletzt || a.seit || ""));
  zugeordnet.sort(nachZuletzt);
  unzugeordnet.sort(nachZuletzt);

  const freigegeben = zugeordnet.filter((p) => p.geprueft);
  const status = freigegeben.length
    ? "registriert"
    : zugeordnet.length
      ? "pruefen"
      : unzugeordnet.length
        ? "unzugeordnet"
        : "nicht";
  return {
    partner: pf ? { name: pf.name, aktiv: pf.aktiv !== false } : null,
    status,
    logins: zugeordnet,
    unzugeordnet,
    zuletzt: zugeordnet.reduce((z, p) => spaeter(z, p.zuletzt), null),
  };
}

async function nestplayStand(pf, schluessel) {
  const np = nestplayDb();
  if (!np) return { eingerichtet: false };

  const [profile, spiele] = await Promise.all([
    np.from("profiles").select("id,unternehmen,name,created_at"),
    np.from("games").select("id,name,category,game_status,created_at,user_id,unternehmen").order("created_at", { ascending: false }),
  ]);
  if (profile.error) throw profile.error;
  if (spiele.error) throw spiele.error;

  // Konten: verknüpftes Profil + alle Profile mit gleichem Firmennamen
  const namen = new Set(schluessel);
  const verknuepft = pf?.nestplay_ref ? profile.data.find((p) => p.id === pf.nestplay_ref) : null;
  if (verknuepft?.unternehmen) namen.add(firmenSchluessel(verknuepft.unternehmen));
  namen.delete("");
  const konten = profile.data.filter((p) => p.id === pf?.nestplay_ref || namen.has(firmenSchluessel(p.unternehmen)));
  const kontoIds = new Set(konten.map((p) => p.id));

  const eigene = spiele.data
    .filter((g) => kontoIds.has(g.user_id) || namen.has(firmenSchluessel(g.unternehmen)))
    .slice(0, MAX_SPIELE);

  // Gespielte Runden: nur Runden, in denen jemand mitgespielt hat
  const runden = new Map();
  if (eigene.length) {
    const { data, error } = await np
      .from("game_sessions")
      .select("game_id,created_at,players(count)")
      .in("game_id", eigene.map((g) => g.id))
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    for (const s of data || []) {
      const n = Number(s.players?.[0]?.count || 0);
      if (!n) continue;
      const r = runden.get(s.game_id) || { runden: 0, spieler: 0, zuletzt: null };
      r.runden++;
      r.spieler += n;
      r.zuletzt = spaeter(r.zuletzt, s.created_at);
      runden.set(s.game_id, r);
    }
  }

  const liste = eigene
    .map((g) => {
      const r = runden.get(g.id) || { runden: 0, spieler: 0, zuletzt: null };
      return {
        id: g.id,
        name: (g.name || "").trim() || "(ohne Titel)",
        kategorie: (g.category || "").trim(),
        live: istLive(g.game_status),
        erstellt: g.created_at,
        link: `${NESTPLAY_URL}/solo/${g.id}`,
        ...r,
      };
    })
    .sort((a, b) => Number(b.live) - Number(a.live) || b.runden - a.runden || a.name.localeCompare(b.name, "de"));

  return {
    eingerichtet: true,
    konten: konten
      .map((p) => ({ name: (p.name || "").trim(), unternehmen: (p.unternehmen || "").trim(), seit: p.created_at, verknuepft: p.id === pf?.nestplay_ref }))
      .sort((a, b) => Number(b.verknuepft) - Number(a.verknuepft) || String(a.seit).localeCompare(String(b.seit))),
    spiele: liste,
    live: liste.filter((g) => g.live).length,
    entwuerfe: liste.filter((g) => !g.live).length,
    runden: liste.reduce((s, g) => s + g.runden, 0),
    spieler: liste.reduce((s, g) => s + g.spieler, 0),
    zuletzt: liste.reduce((z, g) => spaeter(z, g.zuletzt), null),
    link: NESTPLAY_URL,
  };
}

/* Stand für eine Firma aus dem Ausbildungscheck. Fehler in einem Teil
   verhindern den anderen nicht. */
export async function partnerStand(db, { firma, name }) {
  const schluessel = new Set([firmenSchluessel(firma), firmenSchluessel(name)].filter(Boolean));
  let pf = null;
  let pfFehler = null;
  try {
    pf = await partnerFirma(db, firma, schluessel);
    if (pf?.name) schluessel.add(firmenSchluessel(pf.name));
  } catch (err) {
    pfFehler = err;
  }

  const fehler = (teil) => (err) => {
    console.error(`/api/ausbildungscheck/partner (${teil}):`, err?.message || err);
    return { fehler: true };
  };
  const [portal, nestplay] = await Promise.all([
    pfFehler ? fehler("Partner-Portal")(pfFehler) : portalStand(db, pf, schluessel).catch(fehler("Partner-Portal")),
    nestplayStand(pf, schluessel).catch(fehler("NESTplay")),
  ]);

  return { portal, nestplay, abgerufen: new Date().toISOString() };
}
