import { FotoLesenFehler } from "../foto-eingabe.ts";

/** Verkleinert ein Foto lokal auf höchstens maxPx (lange Kante) und liefert JPEG. EXIF-Ausrichtung wird übernommen. */
export async function komprimiereFoto(file: Blob, maxPx = 1600, qualitaet = 0.8): Promise<{ blob: Blob; breite: number; hoehe: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
  const breite = Math.round(bitmap.width * scale);
  const hoehe = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = breite;
  canvas.height = hoehe;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas nicht verfügbar.");
  ctx.drawImage(bitmap, 0, 0, breite, hoehe);
  bitmap.close?.();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Foto konnte nicht umgewandelt werden."))), "image/jpeg", qualitaet)
  );
  return { blob, breite, hoehe };
}

/** iOS-Safari begrenzt Canvas-Flächen (ca. 16,7 MP). Wir bleiben knapp darunter. */
export const MAX_CANVAS_PIXEL = 16_000_000;

/** Skaliert (breite × höhe) proportional so, dass die Fläche höchstens `maxPixel` beträgt; nie hochskalieren. */
export function begrenzeAufPixel(breite: number, hoehe: number, maxPixel = MAX_CANVAS_PIXEL): { breite: number; hoehe: number } {
  const flaeche = breite * hoehe;
  if (flaeche <= maxPixel) return { breite, hoehe };
  const f = Math.sqrt(maxPixel / flaeche);
  return { breite: Math.floor(breite * f), hoehe: Math.floor(hoehe * f) };
}

/** Faktor für „lange Kante ≤ maxPx“ (höchstens 1). */
export function skalaFuerLangeKante(breite: number, hoehe: number, maxPx: number): number {
  return Math.min(1, maxPx / Math.max(breite, hoehe));
}

export type FotoVarianten = {
  /** 1600 px (lange Kante): für PDF und Begehungs-Anzeige, wie bisher. */
  pdf: { blob: Blob; breite: number; hoehe: number };
  /** ca. 600 px für das Raster der Online-Seite. */
  thumb: Blob;
  /** Volle Auflösung: JPEG-Datei unverändert, sonst JPEG in voller Auflösung (max. ~16 MP). */
  original: Blob;
};

/** Zielgrößen der drei Varianten für ein Bild der Größe breite × hoehe (auch im Foto-Worker benutzt, daher ohne DOM). */
export function variantenGroessen(breite: number, hoehe: number) {
  const sPdf = skalaFuerLangeKante(breite, hoehe, 1600);
  const sThumb = skalaFuerLangeKante(breite, hoehe, 600);
  return {
    pdf: { breite: Math.round(breite * sPdf), hoehe: Math.round(hoehe * sPdf) },
    thumb: { breite: Math.round(breite * sThumb), hoehe: Math.round(hoehe * sThumb) },
    original: begrenzeAufPixel(breite, hoehe),
  };
}

/**
 * Varianten, die schon bei der Aufnahme (Kamera-Overlay) im Hintergrund erzeugt wurden, je Datei. So muss das Foto nach
 * „Fertig“ nicht noch einmal dekodiert und verkleinert werden.
 */
const vorbereitet = new WeakMap<Blob, FotoVarianten>();
export function merkeVarianten(datei: Blob, v: FotoVarianten): void {
  vorbereitet.set(datei, v);
}

export async function canvasJpeg(bitmap: ImageBitmap, breite: number, hoehe: number, qualitaet: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = breite;
  canvas.height = hoehe;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas nicht verfügbar.");
  ctx.drawImage(bitmap, 0, 0, breite, hoehe);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Foto konnte nicht umgewandelt werden."))), "image/jpeg", qualitaet)
  );
  // Canvas-Speicher sofort freigeben (iOS hält ihn sonst lange).
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

/**
 * Öffnet ein Foto zum Verkleinern (1.26.1, auch für Galerie/Ordner). Erst `createImageBitmap`; scheitert das (manche
 * Galerie-Formate, Safari bei HEIC), ein zweiter Versuch über `<img>`. Lässt sich das Bild gar nicht öffnen (z. B. HEIC
 * in Chrome auf Android, zu großes Original), kommt eine verständliche Meldung statt einer stillen Ablehnung.
 */
async function oeffneFoto(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      return await createImageBitmap(img);
    } catch {
      const name = typeof File !== "undefined" && file instanceof File ? file.name : "";
      throw new FotoLesenFehler({ name, type: file.type, size: file.size });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/**
 * Erzeugt aus einer Aufnahme drei Varianten (original, pdf, thumb). Das Bild wird einmal dekodiert (EXIF-Ausrichtung
 * wird übernommen). Ein JPEG-Original bleibt byte-identisch (EXIF bleibt erhalten); HEIC/andere werden als JPEG in
 * voller Auflösung abgelegt.
 */
export async function erzeugeFotoVarianten(file: Blob): Promise<FotoVarianten> {
  const fertig = vorbereitet.get(file);
  if (fertig) return fertig;
  const bitmap = await oeffneFoto(file);
  try {
    const g = variantenGroessen(bitmap.width, bitmap.height);
    const pdfB = g.pdf.breite;
    const pdfH = g.pdf.hoehe;
    const pdfBlob = await canvasJpeg(bitmap, pdfB, pdfH, 0.8);

    const thumb = await canvasJpeg(bitmap, g.thumb.breite, g.thumb.hoehe, 0.75);

    let original: Blob;
    if (file.type === "image/jpeg") {
      // Eigenständige Kopie statt der Datei selbst: Ein File aus dem Kamera-Input hängt in Safari an einer temporären Datei,
      // die später fehlen kann (dann schlägt jedes Lesen mit „The object can not be found here“ fehl).
      original = new Blob([await file.arrayBuffer()], { type: "image/jpeg" });
    } else {
      original = await canvasJpeg(bitmap, g.original.breite, g.original.hoehe, 0.92);
    }
    return { pdf: { blob: pdfBlob, breite: pdfB, hoehe: pdfH }, thumb, original };
  } finally {
    bitmap.close?.();
  }
}
