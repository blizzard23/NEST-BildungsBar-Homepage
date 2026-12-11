import TerminAbsagen from "@/components/TerminAbsagen";

// Absage-Link aus Bestätigungs- und Erinnerungsmail und aus der
// WhatsApp-Erinnerung (/termin-absagen/<token>, lib/terminAbsage.js).
// Nicht für Suchmaschinen; Header (no-referrer, no-store) in next.config.mjs.
export const metadata = {
  title: "Termin absagen – NEST BildungsBar",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default function TerminAbsagenPage({ params }) {
  const token = params && typeof params.token === "string" ? decodeURIComponent(params.token) : "";
  return <TerminAbsagen token={token} />;
}
