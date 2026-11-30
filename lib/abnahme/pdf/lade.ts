/**
 * Lädt den PDF-Generator (eigener Chunk). Nach einem Update der App kann eine noch geöffnete oder vom Service Worker
 * vorgehaltene Seite auf Chunks der alten Version zeigen („Failed to load chunk …“). Dann einmal neu laden: Die Seite
 * kommt frisch vom Server, alle Eingaben liegen bereits lokal gespeichert (IndexedDB).
 *
 * Damit es gar nicht erst so weit kommt, lädt die Begehung den Generator schon beim Öffnen vor (`vorladenLokalPdf`).
 * Solange die Seite offen ist, liegt er dann im Speicher, auch wenn zwischendurch eine neue Version ausgeliefert wird.
 */
type LokalPdf = typeof import("./lokal");

const MARKE = "abnahme-chunk-reload";
let geladen: Promise<LokalPdf> | null = null;

export const istChunkFehler = (e: unknown): boolean =>
  /failed to load chunk|loading chunk|chunkloaderror|error loading dynamically imported module|importing a module script failed/i.test(
    e instanceof Error ? `${e.name} ${e.message}` : String(e)
  );

function importiere(): Promise<LokalPdf> {
  geladen ??= import("./lokal").then(
    (m) => {
      try {
        sessionStorage.removeItem(MARKE); // erfolgreich geladen: beim nächsten Update darf wieder automatisch neu geladen werden
      } catch {
        /* egal */
      }
      return m;
    },
    (e) => {
      geladen = null; // nächster Versuch lädt erneut
      throw e;
    }
  );
  return geladen;
}

/** Lädt den PDF-Generator im Hintergrund vor (beim Öffnen der Begehung). Fehler werden hier ignoriert. */
export function vorladenLokalPdf(): void {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  void importiere().catch(() => undefined);
}

export async function ladeLokalPdf(): Promise<LokalPdf> {
  try {
    return await importiere();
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
