"use client";

import { useEffect, useState } from "react";

/**
 * Fängt Darstellungsfehler im Abnahme-Modul ab. Ohne diese Grenze bleibt bei einem Fehler die ganze Seite weiß (iPad/Safari).
 * Zeigt die Meldung an und bietet an, den Offline-Cache (Service Worker, Dateien einer alten App-Version) zu leeren.
 * Lokale Daten (IndexedDB, offene Protokolle) werden dabei NICHT gelöscht.
 */
export default function AbnahmeFehler({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    console.error("Abnahme-Fehler", error);
  }, [error]);

  async function cacheLeeren() {
    setBusy(true);
    try {
      const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
      await Promise.all(regs.map((r) => r.unregister()));
      for (const k of (await caches?.keys?.()) ?? []) await caches.delete(k);
    } catch (e) {
      console.error(e);
    }
    window.location.reload();
  }

  return (
    <div className="aus abn" style={{ padding: 24, maxWidth: 640, margin: "0 auto" }}>
      <h2 className="aus-h2">Die Seite konnte nicht angezeigt werden</h2>
      <p className="aus-muted">Ihre Daten sind nicht verloren. Bitte neu laden; hilft das nicht, den Offline-Cache leeren (lokale Protokolle bleiben erhalten).</p>
      <pre style={{ whiteSpace: "pre-wrap", fontSize: 13, background: "rgba(0,0,0,.06)", padding: 12, overflowX: "auto" }}>
        {error.name}: {error.message}
        {error.digest ? `\n(${error.digest})` : ""}
      </pre>
      <div className="aus-actions">
        <button type="button" className="aus-btn aus-btn-primary aus-btn-lg" onClick={() => reset()}>Erneut versuchen</button>
        <button type="button" className="aus-btn aus-btn-secondary aus-btn-lg" disabled={busy} onClick={cacheLeeren}>Offline-Cache leeren und neu laden</button>
      </div>
    </div>
  );
}
