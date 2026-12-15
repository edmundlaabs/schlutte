/**
 * Neutrale Seite für deaktivierte Karten: im Brand, ohne persönliche Daten, Status 410.
 * Als reines HTML, weil proxy.ts sie direkt mit Status 410 ausliefert (eine Seite kann keinen 410 setzen).
 */
import { BRANDS, type BrandKey } from "./brands.ts";

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function inaktivHtml(brandKey: BrandKey): string {
  const b = BRANDS[brandKey];
  const f = b.farben;
  const schrift = `${b.schrift.familie}, ${b.schrift.rueckfall}`;
  const website = b.website
    ? `<a href="${esc(b.website)}">${esc(b.website.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, ""))}</a>`
    : "";
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="${f.grund}">
<title>${esc(b.name)}</title>
<style>
html,body{margin:0;background:${f.grund};color:${f.text};font-family:${schrift};font-weight:${b.schrift.klein}}
main{box-sizing:border-box;min-height:100dvh;max-width:480px;margin:0 auto;padding:24px;display:flex;flex-direction:column;gap:48px}
.logo{font-size:20px;line-height:20px;letter-spacing:-0.01em}
h1{font-size:32px;line-height:1.1;font-weight:${b.schrift.gross};margin:0;letter-spacing:-0.02em}
p{margin:0;color:${f.text2};font-size:15px;line-height:1.5}
a{color:${f.text};text-underline-offset:3px;display:inline-block;min-height:44px;line-height:44px}
</style>
</head>
<body>
<main>
<div class="logo">${esc(b.logo.wortmarke)}</div>
<div>
<h1>Diese Karte ist nicht mehr aktiv.</h1>
</div>
<p>${esc(b.firma)}<br>${website}</p>
</main>
</body>
</html>`;
}
