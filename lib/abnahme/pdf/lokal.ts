import { holeBlob, speichereBlob } from "../offline/db";
import type { ProtokollDoc } from "../types";
import { erzeugeProtokollPdf, type PdfBild } from "./protokoll";
import { erzeugeQrPng } from "./qr";
import { publicUrl } from "../public-token";
import { waehleMailStufe, zielGroesse, type MailStufe } from "../mail-pdf";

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
  const fotoIds = [...doc.fotos, ...(doc.objektFotos ?? [])].map((f) => f.id).concat((doc.kundenwuensche ?? []).flatMap((w) => (w.foto ? [w.foto.id] : [])));
  return baueProtokollPdf(doc, await leseLokaleBilder(fotoIds, doc.unterschriften.map((u) => u.id)));
}

/** Bilder (Fotos 1600 px, Unterschriften) aus dem Serverstand über signierte URLs. */
async function ladeServerBilder(doc: ProtokollDoc, signed: Record<string, string>): Promise<Map<string, PdfBild>> {
  const bilder = new Map<string, PdfBild>();
  const holen: { id: string; path: string }[] = [
    ...doc.fotos.filter((f) => f.path).map((f) => ({ id: f.id, path: f.path! })),
    ...(doc.objektFotos ?? []).filter((f) => f.path).map((f) => ({ id: f.id, path: f.path! })),
    ...(doc.kundenwuensche ?? []).filter((w) => w.foto?.path).map((w) => ({ id: w.foto!.id, path: w.foto!.path! })),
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
  return bilder;
}

/**
 * PDF aus dem Serverstand neu erzeugen (Büro): Bilder (1600 px) und Unterschriften kommen über signierte URLs.
 * Inhalt und Unterschriften bleiben unverändert; Layout, QR-Code und Link sind die aktuellen.
 */
export async function erzeugeProtokollPdfAusServer(doc: ProtokollDoc, signed: Record<string, string>): Promise<Uint8Array> {
  return baueProtokollPdf(doc, await ladeServerBilder(doc, signed));
}

/**
 * „PDF neu erzeugen“ (1.12.0): interne Fassung und Mail-Fassung aus demselben Serverstand (Bilder nur einmal geladen).
 * Scheitert nur die Mail-Fassung, kommt `mail: null` zurück – die bisherige Mail-Fassung bleibt dann aktuell.
 */
export async function erzeugeBeidePdfAusServer(doc: ProtokollDoc, signed: Record<string, string>): Promise<{ intern: Uint8Array; mail: Uint8Array | null }> {
  const bilder = await ladeServerBilder(doc, signed);
  const intern = await baueProtokollPdf(doc, bilder);
  let mail: Uint8Array | null = null;
  try {
    mail = (await mailPdfAusBildern(doc, bilder)).bytes;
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
export async function erzeugeMailPdfLokal(doc: ProtokollDoc): Promise<{ bytes: Uint8Array; passt: boolean }> {
  return mailPdfAusBildern(doc, await leseLokaleBilder(fotoIdsVon(doc), doc.unterschriften.map((u) => u.id)));
}

const fotoIdsVon = (doc: ProtokollDoc): string[] =>
  [...doc.fotos, ...(doc.objektFotos ?? [])].map((f) => f.id).concat((doc.kundenwuensche ?? []).flatMap((w) => (w.foto ? [w.foto.id] : [])));

/** Mail-Fassung aus vorhandenen Bildern: Fotos stufenweise verkleinert, Unterschriften unverändert. */
async function mailPdfAusBildern(doc: ProtokollDoc, quelle: Map<string, PdfBild>): Promise<{ bytes: Uint8Array; passt: boolean }> {
  const fotoSet = new Set(fotoIdsVon(doc));
  const r = await waehleMailStufe(async (stufe) => {
    const bilder = new Map<string, PdfBild>();
    for (const [id, b] of quelle) bilder.set(id, fotoSet.has(id) ? await verkleinere(b, stufe) : b);
    const bytes = await baueProtokollPdf(doc, bilder);
    return { bytes, size: bytes.length };
  });
  return { bytes: r.ergebnis.bytes, passt: r.passt };
}

/**
 * Beim Abschluss: internes PDF als Blob `pdf:<id>` und komprimiertes Mail-PDF als `pdfmail:<id>` ablegen; der Sync lädt beide hoch.
 * Ein Fehler beim Mail-PDF verhindert den Abschluss nicht (der Versand meldet dann klar, dass es fehlt).
 */
export async function speicherePdfLokal(doc: ProtokollDoc): Promise<void> {
  const bytes = await erzeugeProtokollPdfLokal(doc);
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  await speichereBlob({ id: `pdf:${doc.id}`, docId: doc.id, art: "pdf", mime: "application/pdf", blob, hochgeladen: false });
  try {
    const mail = await erzeugeMailPdfLokal(doc);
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

export async function erzeugeRegiePdfLokal(doc: RegieDoc): Promise<Uint8Array> {
  const bilder = await leseLokaleBilder([], [`${doc.id}-sig`]);
  return erzeugeRegiePdf(doc, { fonts: fontLoaderBrowser, bilder, logoPng: await ladeLogoPng() });
}

export async function speichereRegiePdfLokal(doc: RegieDoc): Promise<void> {
  const bytes = await erzeugeRegiePdfLokal(doc);
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  await speichereBlob({ id: `pdf:${doc.id}`, docId: doc.id, art: "pdf", mime: "application/pdf", blob, hochgeladen: false });
}
