/**
 * Reine Bildfunktionen der App Visu (ohne DOM, in Node getestet): Ansichtsnamen aus Dateinamen,
 * natürliche Sortierung, Rohdaten von pdf.js → RGBA, Transparenz auf Weiß, Weißrand finden.
 */

/** „Visu_1.pdf“ → „Visu 1“, „visu-12_final.PNG“ → „visu 12 final“. Seite > 1 bei mehrseitigen PDFs: „ · Seite n“. */
export function ansichtName(dateiname: string, seite?: number, seiten?: number): string {
  const ohneEndung = dateiname.replace(/^.*[\\/]/, "").replace(/\.[a-z0-9]{2,5}$/i, "");
  const name = ohneEndung.replace(/[_]+/g, " ").replace(/\s*-\s*(?=\d)/g, " ").replace(/\s+/g, " ").trim() || "Ansicht";
  return seiten && seiten > 1 && seite ? `${name} · Seite ${seite}` : name;
}

/** Natürliche Sortierung („Visu 2“ vor „Visu 10“), unabhängig von Groß-/Kleinschreibung. */
export function vergleicheNatuerlich(a: string, b: string): number {
  return a.localeCompare(b, "de", { numeric: true, sensitivity: "base" });
}

/** pdf.js ImageKind (build/pdf.mjs: GRAYSCALE_1BPP = 1, RGB_24BPP = 2, RGBA_32BPP = 3). */
export const IMAGE_KIND = { GRAYSCALE_1BPP: 1, RGB_24BPP: 2, RGBA_32BPP: 3 } as const;

export type PdfBildDaten = { width: number; height: number; kind?: number; data?: Uint8Array | Uint8ClampedArray | null };

/** Rohdaten eines pdf.js-Bildobjekts → RGBA (4 Byte je Pixel). null, wenn das Format unbekannt ist. */
export function zuRgba(bild: PdfBildDaten): Uint8ClampedArray | null {
  const { width: w, height: h, kind, data } = bild;
  if (!data || !w || !h) return null;
  const n = w * h;
  const out = new Uint8ClampedArray(n * 4);
  if (kind === IMAGE_KIND.RGBA_32BPP) {
    if (data.length < n * 4) return null;
    out.set(data.subarray(0, n * 4));
    return out;
  }
  if (kind === IMAGE_KIND.RGB_24BPP) {
    if (data.length < n * 3) return null;
    for (let i = 0, j = 0; i < n; i++, j += 3) {
      out[i * 4] = data[j];
      out[i * 4 + 1] = data[j + 1];
      out[i * 4 + 2] = data[j + 2];
      out[i * 4 + 3] = 255;
    }
    return out;
  }
  if (kind === IMAGE_KIND.GRAYSCALE_1BPP) {
    // 1 Bit je Pixel, Zeilen auf volle Bytes aufgefüllt; 1 = weiß (pdf.js-Konvention nach Decode).
    const zeile = (w + 7) >> 3;
    if (data.length < zeile * h) return null;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const bit = (data[y * zeile + (x >> 3)] >> (7 - (x & 7))) & 1;
        const v = bit ? 255 : 0;
        const o = (y * w + x) * 4;
        out[o] = v; out[o + 1] = v; out[o + 2] = v; out[o + 3] = 255;
      }
    }
    return out;
  }
  return null;
}

/** Transparente/halbtransparente Pixel auf Weiß setzen (über Weiß legen), Ergebnis deckend. Ändert `rgba` direkt. */
export function aufWeiss(rgba: Uint8ClampedArray): Uint8ClampedArray {
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (a === 255) continue;
    const f = a / 255;
    rgba[i] = Math.round(rgba[i] * f + 255 * (1 - f));
    rgba[i + 1] = Math.round(rgba[i + 1] * f + 255 * (1 - f));
    rgba[i + 2] = Math.round(rgba[i + 2] * f + 255 * (1 - f));
    rgba[i + 3] = 255;
  }
  return rgba;
}

export type Rahmen = { x: number; y: number; w: number; h: number };

/**
 * Kleinster Rahmen um alles, was nicht (fast) weiß ist. `schwelle`: ab diesem Wert in allen drei Kanälen gilt ein Pixel als weiß
 * (Antialiasing an der Kante bleibt so im Bild). null = Bild ist ganz weiß.
 */
export function inhaltsRahmen(rgba: Uint8ClampedArray, w: number, h: number, schwelle = 245): Rahmen | null {
  const weiss = (o: number) => rgba[o] >= schwelle && rgba[o + 1] >= schwelle && rgba[o + 2] >= schwelle;
  let oben = -1, unten = -1, links = w, rechts = -1;
  for (let y = 0; y < h; y++) {
    let zeileHatInhalt = false;
    for (let x = 0; x < w; x++) {
      if (!weiss((y * w + x) * 4)) {
        zeileHatInhalt = true;
        if (x < links) links = x;
        if (x > rechts) rechts = x;
      }
    }
    if (zeileHatInhalt) {
      if (oben < 0) oben = y;
      unten = y;
    }
  }
  if (oben < 0) return null;
  return { x: links, y: oben, w: rechts - links + 1, h: unten - oben + 1 };
}

/** Ausschnitt eines RGBA-Bildes kopieren. */
export function ausschnitt(rgba: Uint8ClampedArray, w: number, r: Rahmen): Uint8ClampedArray {
  const out = new Uint8ClampedArray(r.w * r.h * 4);
  for (let y = 0; y < r.h; y++) {
    const start = ((r.y + y) * w + r.x) * 4;
    out.set(rgba.subarray(start, start + r.w * 4), y * r.w * 4);
  }
  return out;
}

/** Größe für eine Vorschau mit höchstens `max` px an der längeren Seite (nie vergrößern). */
export function vorschauGroesse(w: number, h: number, max: number): { w: number; h: number } {
  const f = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * f)), h: Math.max(1, Math.round(h * f)) };
}

export const ERLAUBTE_TYPEN = ["application/pdf", "image/png", "image/jpeg"] as const;

/** Dateityp aus MIME oder Endung; null = nicht unterstützt. */
export function dateiArt(name: string, mime: string): "pdf" | "bild" | null {
  const n = name.toLowerCase();
  if (mime === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (mime === "image/png" || mime === "image/jpeg" || /\.(png|jpe?g)$/.test(n)) return "bild";
  return null;
}
