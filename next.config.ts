import type { NextConfig } from "next";

/**
 * Alte URLs (vor der Navigations-Umstellung) leiten dauerhaft auf die neuen Pfade weiter.
 * Reihenfolge beachten: spezifischere Regeln vor allgemeineren.
 */
const nextConfig: NextConfig = {
  // Das Visitenkarten-Wallpaper liest Schrift, Logos und Lacktexturen (B2.3) zur Laufzeit aus /public (Satori braucht die Bytes).
  outputFileTracingIncludes: {
    "/visitenkarten/karte/[id]/wallpaper": [
      "./public/fonts/IBMPlexSans-Regular.ttf",
      "./public/visitenkarten/*.svg",
      "./public/visitenkarten/hoellental/**/*",
    ],
    "/visitenkarte/[brand]/wallpaper": [
      "./public/fonts/IBMPlexSans-Regular.ttf",
      "./public/visitenkarten/*.svg",
      "./public/visitenkarten/hoellental/**/*",
    ],
  },
  async headers() {
    return [
      {
        // Öffentliche Protokollseite (/p/<token>): nicht indexieren, kein Referrer, nicht cachen.
        source: "/p/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        // Öffentliche Visitenkarten (/k/<slug>): nicht indexieren, kein Referrer. Die Seite ist dynamisch (Deaktivieren wirkt sofort).
        source: "/k/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        // Service Worker nur für das Modul /abnahme: Scope-Freigabe, nie aus dem HTTP-Cache.
        source: "/sw-abnahme.js",
        headers: [
          { key: "Service-Worker-Allowed", value: "/abnahme/" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/start", destination: "/", permanent: true },
      { source: "/kommissionen", destination: "/werkstatt/kommissionen", permanent: true },
      { source: "/kommissionen/:path*", destination: "/werkstatt/kommissionen/:path*", permanent: true },
      { source: "/archiv", destination: "/werkstatt/archiv", permanent: true },
      { source: "/archiv/:path*", destination: "/werkstatt/archiv/:path*", permanent: true },
      { source: "/dokument-erstellen/:path*", destination: "/werkstatt/dokument-erstellen/:path*", permanent: true },
      { source: "/mitarbeiter/zugaenge", destination: "/admin/zugaenge", permanent: true },
      { source: "/mitarbeiter", destination: "/admin/mitarbeiter", permanent: true },
      { source: "/mitarbeiter/:path*", destination: "/admin/mitarbeiter/:path*", permanent: true },
      { source: "/vorlagen", destination: "/werkstatt", permanent: true },
    ];
  },
};

export default nextConfig;
