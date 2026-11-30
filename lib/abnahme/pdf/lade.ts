/**
 * Lädt den PDF-Generator (eigener Chunk). Nach einem Update der App kann eine noch geöffnete oder vom Service Worker
 * vorgehaltene Seite auf Chunks der alten Version zeigen („Failed to load chunk …“). Dann einmal neu laden: Die Seite
 * kommt frisch vom Server, alle Eingaben liegen bereits lokal gespeichert (IndexedDB).
 */
const MARKE = "abnahme-chunk-reload";

export const istChunkFehler = (e: unknown): boolean =>
  /failed to load chunk|loading chunk|chunkloaderror|error loading dynamically imported module|importing a module script failed/i.test(
    e instanceof Error ? `${e.name} ${e.message}` : String(e)
  );

export async function ladeLokalPdf(): Promise<typeof import("./lokal")> {
  try {
    return await import("./lokal");
  } catch (e) {
    if (!istChunkFehler(e)) throw e;
    let schonVersucht = false;
    try {
      schonVersucht = sessionStorage.getItem(MARKE) === "1";
      sessionStorage.setItem(MARKE, "1");
    } catch {
      /* ohne Speicher: nicht automatisch neu laden */
      schonVersucht = true;
    }
    if (!schonVersucht && typeof window !== "undefined") {
      try {
        for (const k of await caches.keys()) if (k.startsWith("abn-pages-")) await caches.delete(k);
      } catch {
        /* egal */
      }
      window.location.reload();
      return new Promise<never>(() => undefined); // Seite lädt neu
    }
    throw new Error("Die App wurde aktualisiert. Bitte die Seite neu laden (Seite oben nach unten ziehen oder Browser-Tab neu öffnen).");
  }
}
