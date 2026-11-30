/** @type {import('next').NextConfig} */

// Internes Vertriebscockpit: nicht in Suchmaschinen, nicht einbettbar, nie cachen.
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
    ];
  },
};

export default nextConfig;
