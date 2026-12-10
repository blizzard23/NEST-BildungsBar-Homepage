import VeranstaltungAbmelden from "@/components/VeranstaltungAbmelden";

// Abmelde-Link aus den Veranstaltungs-Mails (/veranstaltungen/abmelden?t=<token>).
// Nicht für Suchmaschinen; Header (no-referrer, no-store) in next.config.mjs.
export const metadata = {
  title: "Von Veranstaltung abmelden – NEST BildungsBar",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default function VeranstaltungAbmeldenPage({ searchParams }) {
  const t = searchParams && typeof searchParams.t === "string" ? searchParams.t : "";
  return <VeranstaltungAbmelden token={t} />;
}
