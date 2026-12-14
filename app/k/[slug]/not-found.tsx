/** Unbekannte Karte: neutral, ohne Hinweis auf existierende Adressen. */
export default function KarteNichtGefunden() {
  return (
    <main style={{ maxWidth: 480, margin: "0 auto", padding: 24, fontFamily: "'IBM Plex Sans', Arial, sans-serif" }}>
      <h1 style={{ fontSize: 28, fontWeight: 400, margin: "64px 0 12px" }}>Diese Karte gibt es nicht.</h1>
      <p style={{ color: "#555", fontSize: 15, lineHeight: 1.5 }}>Bitte die Adresse prüfen.</p>
    </main>
  );
}
