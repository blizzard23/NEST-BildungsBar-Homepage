import { angemeldet, zugangEingerichtet } from "@/lib/vertrieb";
import Login from "../vertriebscockpit/Login";
import App from "./App";

/* Ausbildungscheck 2027: Interview-Leitfaden fürs Tablet (Jahresplanungsgespräche).
   Internes Werkzeug fürs NEST-Team, gleicher Zugang wie das Vertriebscockpit
   (Team-Passwort VERTRIEB_PASSWORT). Nirgends verlinkt, noindex. */
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Ausbildungscheck 2027 – NEST BildungsBar",
  robots: { index: false, follow: false, nocache: true },
};

const V = (process.env.VERCEL_GIT_COMMIT_SHA || "dev").slice(0, 8);

export default function Page() {
  const eingerichtet = zugangEingerichtet();
  const drin = eingerichtet && angemeldet();
  return (
    <>
      <link rel="stylesheet" href={`/assets/vertrieb.css?v=${V}`} />
      <link rel="stylesheet" href={`/assets/ausbildungscheck.css?v=${V}`} />
      {drin ? <App /> : <Login eingerichtet={eingerichtet} titel="Ausbildungscheck 2027" />}
    </>
  );
}
