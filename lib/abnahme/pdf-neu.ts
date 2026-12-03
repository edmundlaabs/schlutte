/**
 * „PDF neu erzeugen“ (1.12.0, CEO/Admin): interne Fassung und Mail-Fassung eines abgeschlossenen Protokolls werden aus dem
 * gespeicherten Stand neu erstellt. Nie automatisch, immer ein Protokoll nach Bestätigung. Die bisherigen Dateien bleiben
 * liegen und stehen in `abnahme_pdf_historie` („Ältere Fassungen“). Reine Funktionen, getestet.
 */
export type PdfArt = "intern" | "mail";

export const PDF_NEU_GRUND = "PDF neu erzeugt";

/** Neue Speicherorte; der Zeitstempel macht jede Fassung eindeutig (upsert: false). */
export function neuePdfPfade(protokollId: string, jetzt: Date = new Date()): Record<PdfArt, string> {
  const t = jetzt.toISOString().replace(/[:.]/g, "-");
  return { intern: `protokoll/${protokollId}/abnahme-${t}.pdf`, mail: `protokoll/${protokollId}/abnahme-mail-${t}.pdf` };
}

/** Prüft (Server-Aktion), dass ein vom Browser gemeldeter Pfad genau dieses Muster hat. */
export function istNeuerPdfPfad(protokollId: string, pfad: string, art: PdfArt): boolean {
  if (!/^[0-9a-f-]{36}$/i.test(protokollId)) return false;
  const mitte = art === "mail" ? "abnahme-mail-" : "abnahme-";
  return new RegExp(`^protokoll/${protokollId}/${mitte}[0-9T]+[0-9TZ-]*\\.pdf$`).test(pfad);
}

/** Beschriftung eines Verlaufseintrags; Einträge von vor 1.12.0 haben keine Art und waren immer die interne Fassung. */
export function historieTitel(art: string | null | undefined): string {
  return art === "mail" ? "Mail-Fassung" : "Interne Fassung";
}

/** Welche bisherigen Dateien in den Verlauf wandern. Ohne Spalte `art` (Migration fehlt) nur die interne Fassung. */
export function historieZeilen(
  alt: { pdfPath: string | null; pdfMailPath: string | null },
  neu: { mail: string | null },
  mitArt: boolean
): { art: PdfArt; pdfPath: string }[] {
  const out: { art: PdfArt; pdfPath: string }[] = [];
  if (alt.pdfPath) out.push({ art: "intern", pdfPath: alt.pdfPath });
  if (mitArt && neu.mail && alt.pdfMailPath) out.push({ art: "mail", pdfPath: alt.pdfMailPath });
  return out;
}
