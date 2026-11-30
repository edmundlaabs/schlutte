import { holeBlob, speichereBlob } from "../offline/db";
import type { ProtokollDoc } from "../types";
import { erzeugeProtokollPdf, type PdfBild } from "./protokoll";
import { erzeugeQrPng } from "./qr";
import { publicUrl } from "../public-token";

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
async function baueProtokollPdf(doc: ProtokollDoc, bilder: Map<string, PdfBild>): Promise<Uint8Array> {
  // QR-Code für den Online-Link (qrcode läuft ohne Netz und liegt im Chunk des PDF-Generators).
  let qrPng: Uint8Array | null = null;
  if (doc.publicToken) {
    try {
      qrPng = await erzeugeQrPng(publicUrl(doc.publicToken));
    } catch {
      qrPng = null; // PDF entsteht trotzdem, der Link steht im Klartext
    }
  }
  return erzeugeProtokollPdf(doc, { fonts: fontLoaderBrowser, bilder, logoPng: await ladeLogoPng(), qrPng });
}

/**
 * Liest genau die Bilder, die das PDF braucht (Fotos in PDF-Größe und Unterschriften), einzeln aus dem lokalen Speicher.
 * Bewusst nicht „alle Blobs des Dokuments“: Safari wirft sonst bei einem einzigen Blob, dessen Datei fehlt (z. B. ein altes
 * Original direkt aus dem Kamera-Input), „NotFoundError: The object can not be found here“ für die ganze Abfrage.
 * Ein unlesbares Foto wird übersprungen, eine unlesbare Unterschrift bricht mit klarer Meldung ab.
 */
async function leseLokaleBilder(fotoIds: string[], unterschriftIds: string[]): Promise<Map<string, PdfBild>> {
  const bilder = new Map<string, PdfBild>();
  const lies = async (id: string, pflicht: boolean) => {
    try {
      const b = await holeBlob(id);
      if (!b) return;
      bilder.set(id, { bytes: new Uint8Array(await b.blob.arrayBuffer()), mime: b.mime });
    } catch (e) {
      console.error("Lokales Bild nicht lesbar", id, e);
      if (pflicht) throw new Error("Eine Unterschrift ist auf diesem Gerät nicht mehr lesbar. Bitte neu unterschreiben.");
    }
  };
  for (const id of new Set(unterschriftIds)) await lies(id, true);
  for (const id of new Set(fotoIds)) await lies(id, false);
  return bilder;
}

/** Erzeugt das Protokoll-PDF aus den lokalen Daten (ohne Netz) und gibt die Bytes zurück. */
export async function erzeugeProtokollPdfLokal(doc: ProtokollDoc): Promise<Uint8Array> {
  const fotoIds = [...doc.fotos, ...(doc.objektFotos ?? [])].map((f) => f.id);
  return baueProtokollPdf(doc, await leseLokaleBilder(fotoIds, doc.unterschriften.map((u) => u.id)));
}

/**
 * PDF aus dem Serverstand neu erzeugen (Büro, z. B. um den Foto-Link nachzurüsten): Bilder (1600 px) und Unterschriften
 * kommen über signierte URLs. Inhalt und Unterschriften bleiben unverändert, nur QR/Link sind neu.
 */
export async function erzeugeProtokollPdfAusServer(doc: ProtokollDoc, signed: Record<string, string>): Promise<Uint8Array> {
  const bilder = new Map<string, PdfBild>();
  const holen: { id: string; path: string }[] = [
    ...doc.fotos.filter((f) => f.path).map((f) => ({ id: f.id, path: f.path! })),
    ...(doc.objektFotos ?? []).filter((f) => f.path).map((f) => ({ id: f.id, path: f.path! })),
    ...doc.unterschriften.filter((u) => u.bildPath).map((u) => ({ id: u.id, path: u.bildPath! })),
  ];
  for (const h of holen) {
    const url = signed[h.path];
    if (!url) throw new Error("Ein Bild konnte nicht geladen werden (keine signierte URL).");
    const res = await fetch(url);
    if (!res.ok) throw new Error("Ein Bild konnte nicht geladen werden.");
    const blob = await res.blob();
    bilder.set(h.id, { bytes: new Uint8Array(await blob.arrayBuffer()), mime: blob.type || (h.path.endsWith(".png") ? "image/png" : "image/jpeg") });
  }
  return baueProtokollPdf(doc, bilder);
}

/** Beim Abschluss: PDF erzeugen und als Blob `pdf:<id>` ablegen; der Sync lädt es hoch. */
export async function speicherePdfLokal(doc: ProtokollDoc): Promise<void> {
  const bytes = await erzeugeProtokollPdfLokal(doc);
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  await speichereBlob({ id: `pdf:${doc.id}`, docId: doc.id, art: "pdf", mime: "application/pdf", blob, hochgeladen: false });
}

export async function holePdfBlob(docId: string): Promise<Blob | null> {
  return (await holeBlob(`pdf:${docId}`))?.blob ?? null;
}

// ── Regiebericht ──
import type { RegieDoc } from "../types";
import { erzeugeRegiePdf } from "./regie";

export async function erzeugeRegiePdfLokal(doc: RegieDoc): Promise<Uint8Array> {
  const bilder = await leseLokaleBilder([], [`${doc.id}-sig`]);
  return erzeugeRegiePdf(doc, { fonts: fontLoaderBrowser, bilder, logoPng: await ladeLogoPng() });
}

export async function speichereRegiePdfLokal(doc: RegieDoc): Promise<void> {
  const bytes = await erzeugeRegiePdfLokal(doc);
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  await speichereBlob({ id: `pdf:${doc.id}`, docId: doc.id, art: "pdf", mime: "application/pdf", blob, hochgeladen: false });
}
