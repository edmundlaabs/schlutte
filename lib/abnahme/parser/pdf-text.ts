import type { ParsedList, PdfPage, ProfactoFormat } from "./types.ts";
import { parseProfactoPages } from "./profacto.ts";
import { erkenneFormatAusSeiten, parseProfactoAbPages } from "./profacto-ab.ts";

/**
 * Minimale Sicht auf pdfjs-dist, damit dieselbe Extraktion im Browser (pdfjs-dist)
 * und im Test (pdfjs-dist/legacy) läuft. Die Library selbst wird vom Aufrufer übergeben.
 */
type PdfjsLike = {
  getDocument: (src: { data: Uint8Array; useSystemFonts?: boolean }) => {
    promise: Promise<{
      numPages: number;
      getPage: (n: number) => Promise<{
        getViewport: (o: { scale: number }) => { height: number };
        getTextContent: () => Promise<{ items: unknown[]; styles: Record<string, unknown> }>;
        getOperatorList: () => Promise<unknown>;
        commonObjs: { get: (name: string) => { bold?: boolean; name?: string; loadedName?: string } };
      }>;
      destroy?: () => Promise<void>;
    }>;
  };
};

export async function extractPdfPages(data: Uint8Array, pdfjs: PdfjsLike): Promise<PdfPage[]> {
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
  const pages: PdfPage[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const height = page.getViewport({ scale: 1 }).height;
    const content = await page.getTextContent();
    // Schriftobjekte werden erst beim Auswerten der Operatorliste aufgelöst.
    await page.getOperatorList();
    const boldFonts = new Map<string, boolean>();
    for (const fontName of Object.keys(content.styles)) {
      try {
        const f = page.commonObjs.get(fontName);
        boldFonts.set(fontName, Boolean(f.bold) || /bold|black|heavy/i.test(`${f.name ?? ""} ${f.loadedName ?? ""}`));
      } catch {
        boldFonts.set(fontName, false);
      }
    }
    const items = (content.items as { str?: string; transform?: number[]; fontName?: string }[])
      .filter((it) => typeof it.str === "string" && it.transform)
      .map((it) => ({
        str: it.str as string,
        x: it.transform![4],
        y: height - it.transform![5],
        bold: boldFonts.get(it.fontName ?? "") ?? false,
      }));
    pages.push({ height, items });
  }
  await doc.destroy?.();
  return pages;
}

/**
 * Welches Profacto-Dokument? Auftragsbestätigung = Seite 1 enthält das fette Wort „Auftragsbestätigung“ und eine
 * Tabellenkopfzeile mit „Pos.“ und „Bezeichnung“. Sonst „Einfache Positionsliste“ (bisheriges Verhalten).
 * Weitere Dokumente im selben Layout (z. B. Angebot) werden in `DOKUMENTE_IM_AB_LAYOUT` (profacto-ab.ts) ergänzt.
 */
export function erkenneFormat(pages: PdfPage[]): ProfactoFormat {
  return erkenneFormatAusSeiten(pages);
}

/** Liest eine Profacto-PDF (Positionsliste oder Auftragsbestätigung) und verzweigt nach dem erkannten Format. */
export function parseProfactoSeiten(pages: PdfPage[]): ParsedList {
  if (erkenneFormat(pages) === "positionsliste") return { ...parseProfactoPages(pages), format: "positionsliste" };
  return parseProfactoAbPages(pages);
}

export async function parseProfactoPdf(data: Uint8Array, pdfjs: PdfjsLike): Promise<ParsedList> {
  return parseProfactoSeiten(await extractPdfPages(data, pdfjs));
}
