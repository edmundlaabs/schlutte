import { holeBlob, speichereBlob } from "../offline/db";
import type { ProtokollDoc } from "../types";
import { wunschFotosVon } from "../kundenwunsch";
import { erzeugeProtokollPdf, type PdfBild } from "./protokoll";
import { erzeugeQrPng } from "./qr";
import { publicUrl } from "../public-token";
import { waehleMailStufe, zielGroesse, type MailStufe } from "../mail-pdf";
import type { Vorgang } from "../../fortschritt";

/** PDF-Generator meldet 0–100 → in den Vorgang (oder Unterbereich) weiterreichen. */
const alsMelder = (v?: Vorgang) => (v ? (p: number, schritt: string) => v.melde(p, schritt) : undefined);

/** Rendert das Logo (SVG, aus dem Service-Worker-Cache auch offline) einmal als PNG für pdf-lib. */
export async function ladeLogoPng(): Promise<Uint8Array | null> {
  try {
    const svg = await (await fetch("/brand/grabner-schlutte-logo.svg")).blob();
    const url = URL.createObjectURL(svg);
    const img = new Image();
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("Logo nicht ladbar"));
      img.src = url;
    });
    const w = 1200;
    const h = Math.round((w * 155.3) / 566.93);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

export async function fontLoaderBrowser(name: string): Promise<ArrayBuffer> {
  const r = await fetch(`/fonts/${name}`);
  if (!r.ok) throw new Error("PDF-Schrift konnte nicht geladen werden.");
  return r.arrayBuffer();
}

/** Baut QR-Code (offline) und PDF aus Dokument und Bildern. */
async function baueProtokollPdf(doc: ProtokollDoc, bilder: Map<string, PdfBild>, v?: Vorgang): Promise<Uint8Array> {
  v?.melde(0, "QR-Code und Logo werden vorbereitet");
  // QR-Code für den Online-Link (qrcode läuft ohne Netz und liegt im Chunk des PDF-Generators).
  let qrPng: Uint8Array | null = null;
  if (doc.publicToken) {
    try {
      qrPng = await erzeugeQrPng(publicUrl(doc.publicToken));
    } catch {
      qrPng = null; // PDF entsteht trotzdem, der Link steht im Klartext
    }
  }
  return erzeugeProtokollPdf(doc, { fonts: fontLoaderBrowser, bilder, logoPng: await ladeLogoPng(), qrPng, fortschritt: alsMelder(v) });
}

/**
 * Liest genau die Bilder, die das PDF braucht (Fotos in PDF-Größe und Unterschriften), einzeln aus dem lokalen Speicher.
 * Bewusst nicht „alle Blobs des Dokuments“: Safari wirft sonst bei einem einzigen Blob, dessen Datei fehlt (z. B. ein altes
 * Original direkt aus dem Kamera-Input), „NotFoundError: The object can not be found here“ für die ganze Abfrage.
 * Ein unlesbares Foto wird übersprungen, eine unlesbare Unterschrift bricht mit klarer Meldung ab.
 */
async function leseLokaleBilder(fotoIds: string[], unterschriftIds: string[], v?: Vorgang): Promise<Map<string, PdfBild>> {
  const bilder = new Map<string, PdfBild>();
  const gesamt = new Set(unterschriftIds).size + new Set(fotoIds).size;
  let n = 0;
  const lies = async (id: string, pflicht: boolean) => {
    try {
      const b = await holeBlob(id);
      if (!b) return;
      bilder.set(id, { bytes: new Uint8Array(await b.blob.arrayBuffer()), mime: b.mime });
    } catch (e) {
      console.error("Lokales Bild nicht lesbar", id, e);
      if (pflicht) throw new Error("Eine Unterschrift ist auf diesem Gerät nicht mehr lesbar. Bitte neu unterschreiben.");
    }
    v?.anteil(++n, gesamt, `Bild ${n} von ${gesamt} gelesen`);
  };
  for (const id of new Set(unterschriftIds)) await lies(id, true);
  for (const id of new Set(fotoIds)) await lies(id, false);
  return bilder;
}

/** Erzeugt das Protokoll-PDF aus den lokalen Daten (ohne Netz) und gibt die Bytes zurück. */
export async function erzeugeProtokollPdfLokal(doc: ProtokollDoc, v?: Vorgang): Promise<Uint8Array> {
  const bilder = await leseLokaleBilder(fotoIdsVon(doc), doc.unterschriften.map((u) => u.id), v?.bereich(0, 25));
  return baueProtokollPdf(doc, bilder, v?.bereich(25, 100));
}

/** Bilder (Fotos 1600 px, Unterschriften) aus dem Serverstand über signierte URLs. */
async function ladeServerBilder(doc: ProtokollDoc, signed: Record<string, string>, v?: Vorgang): Promise<Map<string, PdfBild>> {
  const bilder = new Map<string, PdfBild>();
  const holen: { id: string; path: string }[] = [
    ...doc.fotos.filter((f) => f.path).map((f) => ({ id: f.id, path: f.path! })),
    ...(doc.objektFotos ?? []).filter((f) => f.path).map((f) => ({ id: f.id, path: f.path! })),
    // Nachtragsfotos: im PDF als Vorschau (Thumb), sonst 1600 px (alte Fotos ohne Vorschau).
    ...(doc.kundenwuensche ?? []).flatMap((w) => wunschFotosVon(w)).filter((f) => f.pathThumb || f.path).map((f) => (f.pathThumb && signed[f.pathThumb] ? { id: `${f.id}:thumb`, path: f.pathThumb } : { id: f.id, path: f.path! })).filter((h) => h.path),
    ...doc.unterschriften.filter((u) => u.bildPath).map((u) => ({ id: u.id, path: u.bildPath! })),
  ];
  v?.melde(0, `${holen.length} Bilder werden geladen`);
  for (const [i, h] of holen.entries()) {
    const url = signed[h.path];
    if (!url) throw new Error("Ein Bild konnte nicht geladen werden (keine signierte URL).");
    const res = await fetch(url);
    if (!res.ok) throw new Error("Ein Bild konnte nicht geladen werden.");
    const blob = await res.blob();
    bilder.set(h.id, { bytes: new Uint8Array(await blob.arrayBuffer()), mime: blob.type || (h.path.endsWith(".png") ? "image/png" : "image/jpeg") });
    v?.anteil(i + 1, holen.length, `Bild ${i + 1} von ${holen.length} geladen`);
  }
  return bilder;
}

/**
 * PDF aus dem Serverstand neu erzeugen (Büro): Bilder (1600 px) und Unterschriften kommen über signierte URLs.
 * Inhalt und Unterschriften bleiben unverändert; Layout, QR-Code und Link sind die aktuellen.
 */
export async function erzeugeProtokollPdfAusServer(doc: ProtokollDoc, signed: Record<string, string>, v?: Vorgang): Promise<Uint8Array> {
  return baueProtokollPdf(doc, await ladeServerBilder(doc, signed, v?.bereich(0, 40)), v?.bereich(40, 100));
}

/**
 * „PDF neu erzeugen“ (1.12.0): interne Fassung und Mail-Fassung aus demselben Serverstand (Bilder nur einmal geladen).
 * Scheitert nur die Mail-Fassung, kommt `mail: null` zurück – die bisherige Mail-Fassung bleibt dann aktuell.
 */
export async function erzeugeBeidePdfAusServer(doc: ProtokollDoc, signed: Record<string, string>, v?: Vorgang): Promise<{ intern: Uint8Array; mail: Uint8Array | null }> {
  const bilder = await ladeServerBilder(doc, signed, v?.bereich(0, 35));
  const intern = await baueProtokollPdf(doc, bilder, v?.bereich(35, 65));
  let mail: Uint8Array | null = null;
  try {
    v?.melde(65, "Mail-Fassung wird erzeugt");
    mail = (await mailPdfAusBildern(doc, bilder, v?.bereich(65, 100))).bytes;
  } catch (e) {
    console.error("Mail-Fassung konnte nicht erzeugt werden", e);
  }
  return { intern, mail };
}

/** Verkleinert ein Bild im Browser (Canvas) auf die Stufe; Fehler → Originalbytes (das PDF entsteht trotzdem). */
async function verkleinere(bild: PdfBild, stufe: MailStufe): Promise<PdfBild> {
  try {
    const bmp = await createImageBitmap(new Blob([bild.bytes as BlobPart], { type: bild.mime }));
    const { w, h } = zielGroesse(bmp.width, bmp.height, stufe.kante);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; // JPEG kennt keine Transparenz
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", stufe.qualitaet));
    if (!blob || blob.size >= bild.bytes.length) return bild;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: "image/jpeg" };
  } catch {
    return bild;
  }
}

/**
 * Komprimierte Fassung nur für den Mailversand: Fotos stufenweise verkleinert (1600 px / ca. 70 % JPEG, bei Bedarf kleiner),
 * Ziel unter 10 MB. Unterschriften (PNG, klein) bleiben unverändert. Das interne PDF bleibt davon unberührt.
 */
export async function erzeugeMailPdfLokal(doc: ProtokollDoc, v?: Vorgang): Promise<{ bytes: Uint8Array; passt: boolean }> {
  const bilder = await leseLokaleBilder(fotoIdsVon(doc), doc.unterschriften.map((u) => u.id), v?.bereich(0, 15));
  return mailPdfAusBildern(doc, bilder, v?.bereich(15, 100));
}

function fotoIdsVon(doc: ProtokollDoc): string[] {
  // Nachtragsfotos: Vorschau (`<id>:thumb`) bevorzugt, die 1600-px-Datei als Ersatz (z. B. vom Server geladenes Foto).
  return [...doc.fotos, ...(doc.objektFotos ?? [])].map((f) => f.id).concat((doc.kundenwuensche ?? []).flatMap((w) => wunschFotosVon(w).flatMap((f) => [`${f.id}:thumb`, f.id])));
}

/** Mail-Fassung aus vorhandenen Bildern: Fotos stufenweise verkleinert, Unterschriften unverändert. */
async function mailPdfAusBildern(doc: ProtokollDoc, quelle: Map<string, PdfBild>, v?: Vorgang): Promise<{ bytes: Uint8Array; passt: boolean }> {
  const fotoSet = new Set(fotoIdsVon(doc));
  let versuch = 0;
  const r = await waehleMailStufe(async (stufe) => {
    // Erste Stufe füllt 0–85 %, jede weitere (kleiner komprimiert) die Hälfte des Rests.
    const i = versuch++;
    const von = i === 0 ? 0 : 85 + 15 * (1 - 0.5 ** (i - 1));
    const bis = i === 0 ? 85 : 85 + 15 * (1 - 0.5 ** i);
    const sv = v?.bereich(von, bis);
    const zusatz = i === 0 ? "" : ` (Stufe ${i + 1}, kleiner)`;
    const bilder = new Map<string, PdfBild>();
    let n = 0;
    for (const [id, b] of quelle) {
      bilder.set(id, fotoSet.has(id) ? await verkleinere(b, stufe) : b);
      sv?.anteil(++n * 0.4, quelle.size, `Fotos werden verkleinert${zusatz}`);
    }
    const bytes = await baueProtokollPdf(doc, bilder, sv?.bereich(40, 100));
    return { bytes, size: bytes.length };
  });
  return { bytes: r.ergebnis.bytes, passt: r.passt };
}

/**
 * Beim Abschluss: internes PDF als Blob `pdf:<id>` und komprimiertes Mail-PDF als `pdfmail:<id>` ablegen; der Sync lädt beide hoch.
 * Ein Fehler beim Mail-PDF verhindert den Abschluss nicht (der Versand meldet dann klar, dass es fehlt).
 */
export async function speicherePdfLokal(doc: ProtokollDoc, v?: Vorgang): Promise<void> {
  const bytes = await erzeugeProtokollPdfLokal(doc, v?.bereich(0, 50));
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  await speichereBlob({ id: `pdf:${doc.id}`, docId: doc.id, art: "pdf", mime: "application/pdf", blob, hochgeladen: false });
  try {
    v?.melde(50, "Mail-Fassung wird erzeugt");
    const mail = await erzeugeMailPdfLokal(doc, v?.bereich(50, 100));
    await speichereBlob({ id: `pdfmail:${doc.id}`, docId: doc.id, art: "pdf", mime: "application/pdf", blob: new Blob([mail.bytes as BlobPart], { type: "application/pdf" }), hochgeladen: false });
  } catch (e) {
    console.error("Mail-PDF konnte nicht erzeugt werden", e);
  }
}

export async function holePdfBlob(docId: string): Promise<Blob | null> {
  return (await holeBlob(`pdf:${docId}`))?.blob ?? null;
}

// ── Regiebericht ──
import type { RegieDoc } from "../types";
import { erzeugeRegiePdf } from "./regie";

export async function erzeugeRegiePdfLokal(doc: RegieDoc, v?: Vorgang): Promise<Uint8Array> {
  const bilder = await leseLokaleBilder([], [`${doc.id}-sig`], v?.bereich(0, 20));
  return erzeugeRegiePdf(doc, { fonts: fontLoaderBrowser, bilder, logoPng: await ladeLogoPng(), fortschritt: alsMelder(v?.bereich(20, 100)) });
}

export async function speichereRegiePdfLokal(doc: RegieDoc, v?: Vorgang): Promise<void> {
  const bytes = await erzeugeRegiePdfLokal(doc, v);
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  await speichereBlob({ id: `pdf:${doc.id}`, docId: doc.id, art: "pdf", mime: "application/pdf", blob, hochgeladen: false });
}
