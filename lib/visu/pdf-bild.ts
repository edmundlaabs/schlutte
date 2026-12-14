/**
 * Eingebettetes Rasterbild aus einer PDF-Seite holen (Vectorworks-Export: ein RGB-Bild mit Alpha-Maske je Seite).
 * Ohne DOM: läuft im Browser und in Node (Tests). pdf.js muss mit `isOffscreenCanvasSupported: false` geöffnet sein,
 * damit Bilder als Rohdaten (data/kind) statt als ImageBitmap kommen – so bleibt die Originalauflösung samt Alpha erhalten.
 */

import { aufWeiss, zuRgba, type PdfBildDaten } from "./bild.ts";

type Ops = { paintImageXObject: number; paintInlineImageXObject: number; paintImageXObjectRepeat?: number };

/** Minimaler Ausschnitt der pdf.js-Seite, den wir brauchen. */
export type PdfSeite = {
  getOperatorList(): Promise<{ fnArray: number[]; argsArray: unknown[][] }>;
  objs: { get(id: string, cb?: (obj: unknown) => void): unknown };
  commonObjs: { get(id: string, cb?: (obj: unknown) => void): unknown };
};

export type ExtrahiertesBild = { width: number; height: number; rgba: Uint8ClampedArray };

function holeObjekt(seite: PdfSeite, id: string): Promise<unknown> {
  const quelle = id.startsWith("g_") ? seite.commonObjs : seite.objs;
  return new Promise((resolve) => {
    let fertig = false;
    const zeit = setTimeout(() => { if (!fertig) { fertig = true; resolve(null); } }, 15_000);
    quelle.get(id, (obj) => {
      if (fertig) return;
      fertig = true;
      clearTimeout(zeit);
      resolve(obj);
    });
  });
}

/**
 * Größtes Rasterbild der Seite (nach Pixelzahl) als deckendes RGBA, Transparenz weiß gefüllt.
 * null = kein lesbares Bild (dann rendert der Aufrufer die Seite und beschneidet den Weißrand).
 */
export async function groesstesBild(seite: PdfSeite, OPS: Ops): Promise<ExtrahiertesBild | null> {
  const liste = await seite.getOperatorList();
  const kandidaten: { id?: string; inline?: PdfBildDaten; pixel: number }[] = [];
  liste.fnArray.forEach((fn, i) => {
    const args = liste.argsArray[i] ?? [];
    if (fn === OPS.paintImageXObject || (OPS.paintImageXObjectRepeat !== undefined && fn === OPS.paintImageXObjectRepeat)) {
      const [id, w, h] = args as [string, number, number];
      if (typeof id === "string") kandidaten.push({ id, pixel: (Number(w) || 0) * (Number(h) || 0) });
    } else if (fn === OPS.paintInlineImageXObject) {
      const bild = args[0] as PdfBildDaten | undefined;
      if (bild?.width && bild?.height) kandidaten.push({ inline: bild, pixel: bild.width * bild.height });
    }
  });
  kandidaten.sort((a, b) => b.pixel - a.pixel);

  for (const k of kandidaten) {
    const roh = (k.inline ?? (k.id ? await holeObjekt(seite, k.id) : null)) as PdfBildDaten | null;
    if (!roh) continue;
    const rgba = zuRgba(roh);
    if (!rgba) continue;
    return { width: roh.width, height: roh.height, rgba: aufWeiss(rgba) };
  }
  return null;
}
