import WartelisteAbmelden from "@/components/WartelisteAbmelden";

// Abmelde-Link aus den Warteliste-Mails (lib/warteliste.js).
// Nicht für Suchmaschinen; Header (no-referrer, no-store) in next.config.mjs.
export const metadata = {
  title: "Von der Warteliste austragen – NEST BildungsBar",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default function WartelisteAbmeldenPage({ params }) {
  const token = params && typeof params.token === "string" ? decodeURIComponent(params.token) : "";
  return <WartelisteAbmelden token={token} />;
}
