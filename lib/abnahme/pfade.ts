/**
 * Storage-Pfade der Abnahme (deterministisch aus Dokument-ID und Blob-ID) und die Ableitung fehlender Pfade.
 * Hintergrund (Fehler vom 02.12.2026, Costantini): Der Pfad eines hochgeladenen Bildes stand nur in einer Variablen des
 * laufenden Syncs. Brach der Sync danach ab (413, 409, Netzabbruch), war er verloren, das Bild galt als „hochgeladen“ und
 * wurde nie eingetragen; ohne Pfad lässt die Abbildung auf die Tabellen Fotos/Unterschriften weg. Reine Logik, testbar.
 */
import type { ProtokollDoc } from "./types.ts";
import { wunschFotosVon } from "./kundenwunsch.ts";

export type BlobArt = "foto" | "unterschrift" | "pdf" | "thumb" | "original";
export type BlobKurz = { id: string; art: BlobArt; hochgeladen: boolean };

export const thumbPfadVon = (docId: string, fotoId: string) => `protokoll/${docId}/fotos/${fotoId}.thumb.jpg`;

export function pfadFuer(docId: string, art: BlobArt, id: string, typ: "abnahme" | "regie"): string {
  const basis = typ === "abnahme" ? `protokoll/${docId}` : `regie/${docId}`;
  if (art === "thumb") return thumbPfadVon(docId, id.replace(/:thumb$/, ""));
  if (art === "foto") return `${basis}/fotos/${id}.jpg`;
  if (art === "pdf" && id.startsWith("pdfmail:")) return `${basis}/abnahme-mail.pdf`;
  if (art === "unterschrift") return typ === "regie" ? `${basis}/unterschrift.png` : `${basis}/unterschriften/${id}.png`;
  return typ === "abnahme" ? `${basis}/abnahme.pdf` : `${basis}/regiebericht.pdf`;
}

/**
 * Ergänzt `gesetzt` um die Pfade bereits hochgeladener Blobs, die im Dokument noch keinen Pfad haben.
 * Vorhandene Einträge und bereits eingetragene Pfade bleiben unberührt. Gibt die Anzahl ergänzter Pfade zurück.
 */
export function leitePfadeAb(doc: ProtokollDoc, docId: string, blobs: readonly BlobKurz[], gesetzt: Map<string, string>): number {
  const hoch = new Set(blobs.filter((b) => b.hochgeladen).map((b) => b.id));
  let n = 0;
  const setze = (key: string, pfad: string) => {
    if (gesetzt.has(key)) return;
    gesetzt.set(key, pfad);
    n++;
  };
  const foto = (f: { id: string; path: string | null; pathThumb?: string | null }) => {
    if (!f.path && hoch.has(f.id)) setze(f.id, pfadFuer(docId, "foto", f.id, "abnahme"));
    if (!f.pathThumb && hoch.has(`${f.id}:thumb`)) setze(`${f.id}:thumb`, thumbPfadVon(docId, f.id));
  };
  doc.fotos.forEach(foto);
  (doc.objektFotos ?? []).forEach(foto);
  (doc.kundenwuensche ?? []).forEach((w) => wunschFotosVon(w).forEach(foto));
  for (const u of doc.unterschriften) if (!u.bildPath && hoch.has(u.id)) setze(u.id, pfadFuer(docId, "unterschrift", u.id, "abnahme"));
  if (!doc.pdfPath && hoch.has(`pdf:${docId}`)) setze(`pdf:${docId}`, pfadFuer(docId, "pdf", `pdf:${docId}`, "abnahme"));
  if (!doc.pdfMailPath && hoch.has(`pdfmail:${docId}`)) setze(`pdfmail:${docId}`, pfadFuer(docId, "pdf", `pdfmail:${docId}`, "abnahme"));
  return n;
}

/** Fotos und Unterschriften, die zwar im Dokument stehen, aber (noch) keinen Speicherpfad haben. */
export function pfadWarnungen(doc: Pick<ProtokollDoc, "fotos" | "objektFotos" | "unterschriften" | "kundenwuensche">): { fotos: number; unterschriften: number } {
  const ohne = (l: readonly { path: string | null }[]) => l.filter((f) => !f.path).length;
  return {
    fotos: ohne(doc.fotos) + ohne(doc.objektFotos ?? []) + ohne((doc.kundenwuensche ?? []).flatMap((w) => wunschFotosVon(w))),
    unterschriften: doc.unterschriften.filter((u) => !u.bildPath).length,
  };
}

/** Verständliche Meldung, wenn der Server eine Datei wegen ihrer Größe ablehnt (413 / „Payload too large“). */
export function uploadFehlerText(meldung: string, art: BlobArt | undefined, status?: number | string): string {
  if (String(status) === "413" || /\b413\b|payload too large|exceeded the maximum allowed size/i.test(meldung)) {
    return art === "pdf" ? "PDF zu groß für den Server – Büro informieren." : "Datei zu groß für den Server – Büro informieren.";
  }
  return `Upload fehlgeschlagen: ${meldung}`;
}
