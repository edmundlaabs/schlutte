"use client";

import { useEffect } from "react";

/** Inhalt der error.tsx-Dateien: sagt, dass etwas nicht geladen wurde, statt Ersatzdaten zu zeigen. */
export function Ladefehler({ error, erneut, titel }: { error: Error & { digest?: string }; erneut: () => void; titel: string }) {
  useEffect(() => {
    console.error(titel, error);
  }, [error, titel]);
  return (
    <div role="alert" style={{ padding: "40px 24px", maxWidth: 640, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
      <h1 className="grb-h-h1">{titel}</h1>
      <p style={{ fontFamily: "var(--font-sans)", fontSize: 15, lineHeight: 1.5, color: "var(--fg-muted)", margin: 0 }}>
        Bitte Verbindung prüfen und erneut versuchen. Bleibt der Fehler, gib bitte im Büro Bescheid.
        {error.digest ? ` (Code ${error.digest})` : ""}
      </p>
      <button type="button" className="grb-btn grb-btn-primary" onClick={erneut}>Erneut versuchen</button>
    </div>
  );
}
