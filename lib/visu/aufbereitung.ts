/**
 * Aufbereitung im Browser (Neues Projekt): PDFs und Bilder → je Ansicht ein PNG in Originalauflösung plus kleine JPG-Vorschau.
 * PDF: eingebettetes Rasterbild der Seite (Vectorworks: RGB + Alpha-Maske), Transparenz weiß. Fallback ohne Rasterbild:
 * Seite mit 300 dpi rendern und den Weißrand beschneiden. Nur im Browser verwenden (Canvas, pdf.js per dynamischem Import).
 */

import { ansichtName, aufWeiss, ausschnitt, dateiArt, inhaltsRahmen, vorschauGroesse } from "./bild.ts";
import { groesstesBild, type PdfSeite } from "./pdf-bild.ts";

/** Lokaler pdf.js-Worker (wie in der Abnahme, Version per Test an node_modules gekoppelt). */
const PDFJS_WORKER_URL = "/pdfjs/pdf.worker.min.mjs";
/** Vorschau für Listen (längere Seite). */
export const VORSCHAU_KLEIN_PX = 800;
/** Obergrenze für das Rendern einer Seite ohne Rasterbild (Speichergrenze der Browser, v. a. Safari). */
const MAX_RENDER_PIXEL = 60_000_000;

export type AufbereiteteAnsicht = {
  name: string;
  quelleDateiname: string;
  seite: number | null;
  breite: number;
  hoehe: number;
  png: Blob;
  vorschau: Blob;
  methode: "eingebettet" | "gerendert" | "bild";
};

type Pdfjs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let pdfjsPromise: Promise<Pdfjs> | null = null;
function ladePdfjs(): Promise<Pdfjs> {
  pdfjsPromise ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((m) => {
    m.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    return m;
  }, (e) => {
    pdfjsPromise = null;
    throw e;
  });
  return pdfjsPromise;
}

function leinwand(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function alsBlob(c: HTMLCanvasElement, typ: "image/png" | "image/jpeg", qualitaet?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("Bild konnte nicht erzeugt werden (zu groß für diesen Browser?)."))), typ, qualitaet)
  );
}

async function ausRgba(rgba: Uint8ClampedArray, w: number, h: number): Promise<{ png: Blob; vorschau: Blob }> {
  const c = leinwand(w, h);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas nicht verfügbar.");
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
  const png = await alsBlob(c, "image/png");
  const v = vorschauGroesse(w, h, VORSCHAU_KLEIN_PX);
  const k = leinwand(v.w, v.h);
  const kctx = k.getContext("2d")!;
  kctx.imageSmoothingQuality = "high";
  kctx.drawImage(c, 0, 0, v.w, v.h);
  const vorschau = await alsBlob(k, "image/jpeg", 0.8);
  c.width = c.height = 0; // Speicher sofort freigeben
  return { png, vorschau };
}

async function seiteRendern(seite: Awaited<ReturnType<Awaited<ReturnType<Pdfjs["getDocument"]>["promise"]>["getPage"]>>): Promise<{ rgba: Uint8ClampedArray; w: number; h: number }> {
  let skala = 300 / 72;
  const basis = seite.getViewport({ scale: 1 });
  if (basis.width * basis.height * skala * skala > MAX_RENDER_PIXEL) skala = Math.sqrt(MAX_RENDER_PIXEL / (basis.width * basis.height));
  const vp = seite.getViewport({ scale: skala });
  const c = leinwand(Math.floor(vp.width), Math.floor(vp.height));
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas nicht verfügbar.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  await seite.render({ canvasContext: ctx, canvas: c, viewport: vp }).promise;
  const voll = ctx.getImageData(0, 0, c.width, c.height).data;
  const rahmen = inhaltsRahmen(voll, c.width, c.height) ?? { x: 0, y: 0, w: c.width, h: c.height };
  const rgba = ausschnitt(voll, c.width, rahmen);
  c.width = c.height = 0;
  return { rgba, w: rahmen.w, h: rahmen.h };
}

async function pdfAufbereiten(datei: File, melde: (text: string) => void): Promise<AufbereiteteAnsicht[]> {
  const pdfjs = await ladePdfjs();
  // isOffscreenCanvasSupported: false → Bilder als Rohdaten (Originalauflösung, Alpha), nicht als ImageBitmap.
  const task = pdfjs.getDocument({ data: new Uint8Array(await datei.arrayBuffer()), isOffscreenCanvasSupported: false, verbosity: 0 });
  try {
    const pdf = await task.promise;
    const ergebnis: AufbereiteteAnsicht[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      melde(pdf.numPages > 1 ? `${datei.name}: Seite ${n} von ${pdf.numPages}` : datei.name);
      const seite = await pdf.getPage(n);
      const bild = await groesstesBild(seite as unknown as PdfSeite, pdfjs.OPS);
      const roh = bild ? { rgba: bild.rgba, w: bild.width, h: bild.height } : await seiteRendern(seite);
      const { png, vorschau } = await ausRgba(roh.rgba, roh.w, roh.h);
      ergebnis.push({
        name: ansichtName(datei.name, n, pdf.numPages),
        quelleDateiname: datei.name,
        seite: pdf.numPages > 1 ? n : null,
        breite: roh.w,
        hoehe: roh.h,
        png,
        vorschau,
        methode: bild ? "eingebettet" : "gerendert",
      });
      seite.cleanup();
    }
    return ergebnis;
  } finally {
    await task.destroy();
  }
}

async function bildAufbereiten(datei: File): Promise<AufbereiteteAnsicht> {
  const bitmap = await createImageBitmap(datei);
  try {
    const c = leinwand(bitmap.width, bitmap.height);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas nicht verfügbar.");
    ctx.drawImage(bitmap, 0, 0);
    const rgba = aufWeiss(ctx.getImageData(0, 0, c.width, c.height).data);
    const { png, vorschau } = await ausRgba(rgba, c.width, c.height);
    return { name: ansichtName(datei.name), quelleDateiname: datei.name, seite: null, breite: c.width, hoehe: c.height, png, vorschau, methode: "bild" };
  } finally {
    bitmap.close();
  }
}

/** Eine Datei → Ansichten (PDF: je Seite eine). Wirft verständliche Fehler. */
export async function bereiteDateiAuf(datei: File, melde: (text: string) => void = () => {}): Promise<AufbereiteteAnsicht[]> {
  const art = dateiArt(datei.name, datei.type);
  if (!art) throw new Error(`„${datei.name}“: Nur PDF, PNG oder JPG.`);
  try {
    if (art === "pdf") return await pdfAufbereiten(datei, melde);
    melde(datei.name);
    return [await bildAufbereiten(datei)];
  } catch (e) {
    const grund = e instanceof Error ? e.message : String(e);
    throw new Error(`„${datei.name}“ konnte nicht gelesen werden: ${grund}`);
  }
}
