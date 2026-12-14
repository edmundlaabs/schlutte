import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { ansichtName, aufWeiss, ausschnitt, dateiArt, inhaltsRahmen, vergleicheNatuerlich, vorschauGroesse, zuRgba, IMAGE_KIND } from "./bild.ts";
import { groesstesBild, type PdfSeite } from "./pdf-bild.ts";

test("Ansichtsname aus Dateiname", () => {
  assert.equal(ansichtName("Visu_1.pdf"), "Visu 1");
  assert.equal(ansichtName("C:\\Pläne\\visu-12_final.PNG"), "visu 12 final");
  assert.equal(ansichtName("Bad-Ansicht Süd.jpg"), "Bad-Ansicht Süd");
  assert.equal(ansichtName("Visu_3.pdf", 2, 3), "Visu 3 · Seite 2");
  assert.equal(ansichtName("Visu_3.pdf", 1, 1), "Visu 3");
  assert.equal(ansichtName(".pdf"), "Ansicht");
});

test("Natürliche Sortierung: Visu 2 vor Visu 10", () => {
  assert.deepEqual(["Visu 10", "visu 2", "Visu 1"].sort(vergleicheNatuerlich), ["Visu 1", "visu 2", "Visu 10"]);
});

test("Dateiart: PDF, PNG, JPG; anderes abgelehnt", () => {
  assert.equal(dateiArt("a.PDF", ""), "pdf");
  assert.equal(dateiArt("a", "image/jpeg"), "bild");
  assert.equal(dateiArt("a.jpeg", ""), "bild");
  assert.equal(dateiArt("a.tif", "image/tiff"), null);
});

test("pdf.js-Rohdaten → RGBA (RGB, RGBA, 1 Bit)", () => {
  assert.deepEqual([...zuRgba({ width: 1, height: 1, kind: IMAGE_KIND.RGB_24BPP, data: new Uint8Array([1, 2, 3]) })!], [1, 2, 3, 255]);
  assert.deepEqual([...zuRgba({ width: 1, height: 1, kind: IMAGE_KIND.RGBA_32BPP, data: new Uint8Array([1, 2, 3, 4]) })!], [1, 2, 3, 4]);
  const bw = zuRgba({ width: 2, height: 1, kind: IMAGE_KIND.GRAYSCALE_1BPP, data: new Uint8Array([0b10000000]) })!;
  assert.deepEqual([...bw], [255, 255, 255, 255, 0, 0, 0, 255]);
  assert.equal(zuRgba({ width: 2, height: 2, kind: IMAGE_KIND.RGB_24BPP, data: new Uint8Array(3) }), null);
  assert.equal(zuRgba({ width: 1, height: 1, kind: 9, data: new Uint8Array(4) }), null);
});

test("Transparenz wird weiß, halbtransparent wird gemischt", () => {
  const px = aufWeiss(new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255, 100, 0, 200, 128]));
  assert.deepEqual([...px], [255, 255, 255, 255, 0, 0, 0, 255, 177, 127, 227, 255]);
});

test("Weißrand finden und beschneiden", () => {
  const w = 5, h = 4;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  const setze = (x: number, y: number) => { const o = (y * w + x) * 4; rgba[o] = 10; rgba[o + 1] = 20; rgba[o + 2] = 30; };
  setze(1, 1); setze(3, 2);
  assert.deepEqual(inhaltsRahmen(rgba, w, h), { x: 1, y: 1, w: 3, h: 2 });
  const teil = ausschnitt(rgba, w, { x: 1, y: 1, w: 3, h: 2 });
  assert.equal(teil.length, 3 * 2 * 4);
  assert.deepEqual([...teil.subarray(0, 4)], [10, 20, 30, 255]);
  assert.equal(inhaltsRahmen(new Uint8ClampedArray(16).fill(255), 2, 2), null);
  // Fast-Weiß (Kantenglättung) unter der Schwelle bleibt Inhalt
  const kante = new Uint8ClampedArray([255, 255, 255, 255, 240, 240, 240, 255]);
  assert.deepEqual(inhaltsRahmen(kante, 2, 1), { x: 1, y: 0, w: 1, h: 1 });
});

test("Vorschaugröße: längere Seite begrenzt, nie vergrößert", () => {
  assert.deepEqual(vorschauGroesse(4000, 2000, 800), { w: 800, h: 400 });
  assert.deepEqual(vorschauGroesse(300, 600, 800), { w: 300, h: 600 });
});

// ── Echtes PDF wie aus Vectorworks: RGB-Bild mit Alpha-Maske (SMask), mit pdf-lib erzeugt, mit pdf.js gelesen ──
function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
function png(w: number, h: number, rgba: (x: number, y: number) => [number, number, number, number]): Uint8Array {
  const chunk = (typ: string, daten: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(daten.length);
    const td = Buffer.concat([Buffer.from(typ), daten]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const roh = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) roh.set(rgba(x, y), y * (1 + w * 4) + 1 + x * 4);
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(roh)), chunk("IEND", Buffer.alloc(0))]));
}

test("PDF mit eingebettetem RGB+Alpha-Bild: Originalauflösung, Rand transparent → weiß", async () => {
  const { PDFDocument } = await import("pdf-lib");
  const W = 64, H = 40;
  // Rand 4 px transparent, innen rot
  const bild = png(W, H, (x, y) => (x < 4 || y < 4 || x >= W - 4 || y >= H - 4 ? [0, 0, 0, 0] : [200, 30, 20, 255]));
  const doc = await PDFDocument.create();
  const seite = doc.addPage([595, 842]);
  const eingebettet = await doc.embedPng(bild);
  seite.drawImage(eingebettet, { x: 50, y: 300, width: 400, height: 250 }); // kleiner skaliert als das Original
  const bytes = await doc.save();

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: bytes, isOffscreenCanvasSupported: false, verbosity: 0 });
  const pdf = await task.promise;
  const page = await pdf.getPage(1);
  const ergebnis = await groesstesBild(page as unknown as PdfSeite, pdfjs.OPS);
  assert.ok(ergebnis);
  assert.equal(ergebnis.width, W);
  assert.equal(ergebnis.height, H);
  const px = (x: number, y: number) => [...ergebnis.rgba.subarray((y * W + x) * 4, (y * W + x) * 4 + 4)];
  assert.deepEqual(px(0, 0), [255, 255, 255, 255]);
  assert.deepEqual(px(10, 10), [200, 30, 20, 255]);
  await task.destroy();
});

test("PDF ohne Rasterbild: null (Aufrufer rendert die Seite)", async () => {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.addPage([200, 200]).drawRectangle({ x: 10, y: 10, width: 50, height: 50, color: rgb(1, 0, 0) });
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: await doc.save(), isOffscreenCanvasSupported: false, verbosity: 0 });
  const pdf = await task.promise;
  assert.equal(await groesstesBild((await pdf.getPage(1)) as unknown as PdfSeite, pdfjs.OPS), null);
  await task.destroy();
});

test("Pfade: deterministisch, nur mit gültigen Kennungen", async () => {
  const { pfade, normalisiereKommission } = await import("./pfade.ts");
  const p = "11111111-1111-4111-8111-111111111111", a = "22222222-2222-4222-8222-222222222222";
  assert.equal(pfade.original(p, a), `${p}/${a}/original.png`);
  assert.equal(pfade.versionVorschau(p, a, 3), `${p}/${a}/v3_vorschau.jpg`);
  assert.throws(() => pfade.original("../x", a));
  assert.throws(() => pfade.version(p, a, 0));
  assert.deepEqual(normalisiereKommission(" 123 456 "), { ok: true, nr: "123456" });
  assert.deepEqual(normalisiereKommission(""), { ok: true, nr: null });
  assert.deepEqual(normalisiereKommission("12345"), { ok: false });
});
