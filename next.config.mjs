/** @type {import('next').NextConfig} */

// Interne Seiten (Vertriebscockpit, Ausbildungscheck) und Seiten mit Token in der URL:
// nicht in Suchmaschinen, nicht einbettbar, nie cachen, kein Referrer.
const INTERN = [
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Cache-Control", value: "no-store, max-age=0" },
];

const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      { source: "/vertriebscockpit", headers: INTERN },
      { source: "/api/vertrieb/:path*", headers: INTERN },
      { source: "/ausbildungscheck", headers: INTERN },
      { source: "/api/ausbildungscheck", headers: INTERN },
      { source: "/api/ausbildungscheck/:path*", headers: INTERN },
      // Abmelde-Link aus den Veranstaltungs-Mails: Token steht in der URL
      { source: "/veranstaltungen/abmelden", headers: INTERN },
      { source: "/api/veranstaltung-abmeldung", headers: INTERN },
      // Absage-Link für Beratungstermine (Mails + WhatsApp): Token steht in der URL
      { source: "/termin-absagen/:token*", headers: INTERN },
      { source: "/api/termin-absage", headers: INTERN },
      // Warteliste: Buchungs- und Abmelde-Links tragen ein Token in der URL
      { source: "/warteliste/:pfad*", headers: INTERN },
      { source: "/api/warteliste/:pfad*", headers: INTERN },
    ];
  },
};

export default nextConfig;
