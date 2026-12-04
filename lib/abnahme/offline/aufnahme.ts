/**
 * Aufnahme aus der eigenen Kameraansicht: Einzelbild sofort festhalten, Umwandlung in JPEG und die drei Varianten
 * (original, pdf, thumb) danach im Hintergrund, bevorzugt im Foto-Worker (blockiert die Oberfläche nicht).
 * Die fertigen Varianten werden zur Datei gemerkt, damit `erzeugeFotoVarianten` sie nach „Fertig“ nicht neu rechnet.
 */
import { canvasJpeg, merkeVarianten, variantenGroessen, type FotoVarianten } from "./images";

/** Hält das aktuelle Videobild fest (schnell, ohne JPEG-Kodierung). */
export async function einzelbild(video: HTMLVideoElement): Promise<ImageBitmap> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(video);
    } catch {
      // weiter mit Canvas
    }
  }
  const c = document.createElement("canvas");
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas nicht verfügbar.");
  ctx.drawImage(video, 0, 0);
  const b = await createImageBitmap(c);
  c.width = 0;
  c.height = 0;
  return b;
}

type Antwort = { id: number; ok: true; blobs: [Blob, Blob, Blob] } | { id: number; ok: false; fehler: string };
type Groessen = ReturnType<typeof variantenGroessen>;

/**
 * Worker-Quelltext (inline als Blob-URL: Turbopack bündelt `new Worker(new URL(…))` hier nicht, sondern kopiert die
 * .ts-Datei roh). Der Worker kodiert nur; die Zielgrößen rechnet der Hauptthread (variantenGroessen).
 */
const WORKER_QUELLE = `
async function jpeg(bitmap, b, h, q) {
  const c = new OffscreenCanvas(b, h);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("OffscreenCanvas 2D nicht verfügbar.");
  ctx.drawImage(bitmap, 0, 0, b, h);
  const blob = await c.convertToBlob({ type: "image/jpeg", quality: q });
  c.width = 0; c.height = 0;
  return blob;
}
self.onmessage = async (e) => {
  const { id, bitmap, g } = e.data;
  try {
    const original = await jpeg(bitmap, g.original.breite, g.original.hoehe, 0.92);
    const pdf = await jpeg(bitmap, g.pdf.breite, g.pdf.hoehe, 0.8);
    const thumb = await jpeg(bitmap, g.thumb.breite, g.thumb.hoehe, 0.75);
    self.postMessage({ id, ok: true, blobs: [original, pdf, thumb] });
  } catch (err) {
    self.postMessage({ id, ok: false, fehler: String(err && err.message || err) });
  } finally {
    bitmap.close();
  }
};
`;

let worker: Worker | null | undefined;
let naechsteId = 1;
const wartend = new Map<number, { resolve: (b: [Blob, Blob, Blob]) => void; reject: (e: Error) => void }>();

function workerHolen(): Worker | null {
  if (worker !== undefined) return worker;
  worker = null;
  try {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return null;
    const probe = new OffscreenCanvas(1, 1);
    if (!probe.getContext("2d") || typeof probe.convertToBlob !== "function") return null;
    const url = URL.createObjectURL(new Blob([WORKER_QUELLE], { type: "text/javascript" }));
    const w = new Worker(url);
    w.onmessage = (e: MessageEvent<Antwort>) => {
      const a = e.data;
      const p = wartend.get(a.id);
      if (!p) return;
      wartend.delete(a.id);
      if (a.ok) p.resolve(a.blobs);
      else p.reject(new Error(a.fehler));
    };
    w.onerror = () => {
      // Worker kaputt: offene Aufträge scheitern, künftige laufen im Hauptthread.
      for (const p of wartend.values()) p.reject(new Error("Foto-Worker fehlgeschlagen."));
      wartend.clear();
      w.terminate();
      worker = null;
    };
    worker = w;
  } catch {
    worker = null;
  }
  return worker;
}

async function imHauptthread(bitmap: ImageBitmap): Promise<FotoVarianten> {
  try {
    const g = variantenGroessen(bitmap.width, bitmap.height);
    const original = await canvasJpeg(bitmap, g.original.breite, g.original.hoehe, 0.92);
    const pdf = await canvasJpeg(bitmap, g.pdf.breite, g.pdf.hoehe, 0.8);
    const thumb = await canvasJpeg(bitmap, g.thumb.breite, g.thumb.hoehe, 0.75);
    return { original, thumb, pdf: { blob: pdf, ...g.pdf } };
  } finally {
    bitmap.close();
  }
}

async function imWorker(w: Worker, bitmap: ImageBitmap): Promise<FotoVarianten> {
  const id = naechsteId++;
  const g: Groessen = variantenGroessen(bitmap.width, bitmap.height);
  const [original, pdf, thumb] = await new Promise<[Blob, Blob, Blob]>((resolve, reject) => {
    wartend.set(id, { resolve, reject });
    w.postMessage({ id, bitmap, g }, [bitmap]);
  });
  return { original, thumb, pdf: { blob: pdf, ...g.pdf } };
}

// Aufträge nacheinander: mehrere 12-MP-Bilder gleichzeitig kodieren sprengt auf iOS den Speicher.
let kette: Promise<unknown> = Promise.resolve();

/** Wandelt ein festgehaltenes Bild in eine JPEG-Datei samt Varianten um (Bitmap wird dabei freigegeben). */
export function verarbeiteAufnahme(bitmap: ImageBitmap): Promise<File> {
  const lauf = kette.then(async () => {
    const w = workerHolen();
    const v = w ? await imWorker(w, bitmap) : await imHauptthread(bitmap);
    const datei = new File([v.original], `foto-${Date.now()}.jpg`, { type: "image/jpeg" });
    merkeVarianten(datei, { ...v, original: datei });
    return datei;
  });
  kette = lauf.catch(() => undefined);
  return lauf;
}
