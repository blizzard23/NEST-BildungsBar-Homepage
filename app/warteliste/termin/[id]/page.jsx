import WartelisteTermin from "@/components/WartelisteTermin";

// Buchungs-Link aus dem Warteliste-Hinweis „Platz frei geworden“
// (Mail und WhatsApp-Button, lib/warteliste.js). Nicht für Suchmaschinen;
// Header (no-referrer, no-store) in next.config.mjs.
export const metadata = {
  title: "Freier Termin – NEST BildungsBar",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default function WartelisteTerminPage({ params }) {
  const id = params && typeof params.id === "string" ? decodeURIComponent(params.id) : "";
  return <WartelisteTermin id={id} />;
}
