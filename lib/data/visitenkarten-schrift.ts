import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Lizenzierte Hausschrift von Studio höllental (PP Neue Montreal).
 * Die Dateien liegen nicht im Repo (öffentlich), sondern im privaten Bucket `visitenkarten` unter `schriften/`.
 * Ausgeliefert nur über die Schlutte selbst: /k/schrift/<datei> (ohne CORS, also nicht auf fremden Seiten nutzbar)
 * und serverseitig fürs Wallpaper.
 */
export const HAUSSCHRIFTEN = {
  "PPNeueMontreal-Book.woff": { familie: "PP Neue Montreal", gewicht: 400 },
  "PPNeueMontreal-Medium.woff": { familie: "PP Neue Montreal", gewicht: 500 },
} as const;

export type HausschriftDatei = keyof typeof HAUSSCHRIFTEN;

export function istHausschrift(datei: string): datei is HausschriftDatei {
  return Object.prototype.hasOwnProperty.call(HAUSSCHRIFTEN, datei);
}

const cache = new Map<HausschriftDatei, Promise<ArrayBuffer | null>>();

/** Bytes der Schrift (pro Serverinstanz zwischengespeichert); null, wenn sie fehlt. */
export function ladeHausschrift(datei: HausschriftDatei): Promise<ArrayBuffer | null> {
  let p = cache.get(datei);
  if (!p) {
    p = (async () => {
      const dl = await createAdminClient().storage.from("visitenkarten").download(`schriften/${datei}`);
      if (dl.error || !dl.data) {
        console.error("[visitenkarten] Schrift fehlt", datei, dl.error?.message);
        cache.delete(datei);
        return null;
      }
      return dl.data.arrayBuffer();
    })();
    cache.set(datei, p);
  }
  return p;
}
