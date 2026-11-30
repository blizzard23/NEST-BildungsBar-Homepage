import { angemeldet, zugangEingerichtet } from "@/lib/vertrieb";
import Cockpit from "./Cockpit";
import Login from "./Login";

/* Vertriebscockpit: internes Werkzeug fürs NEST-Team. Nirgends verlinkt,
   nicht in Suchmaschinen und nur mit Team-Passwort nutzbar. Ohne gültige
   Sitzung wird ausschließlich das Login gerendert; die Daten liefert
   /api/vertrieb erst nach dem Login. */
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Vertriebscockpit – NEST BildungsBar",
  robots: { index: false, follow: false, nocache: true },
};

// Wie im Root-Layout: Cache-Busting über den Commit-SHA.
const V = (process.env.VERCEL_GIT_COMMIT_SHA || "dev").slice(0, 8);

export default function Page() {
  const eingerichtet = zugangEingerichtet();
  const drin = eingerichtet && angemeldet();
  return (
    <>
      <link rel="stylesheet" href={`/assets/vertrieb.css?v=${V}`} />
      {drin ? <Cockpit /> : <Login eingerichtet={eingerichtet} />}
    </>
  );
}
