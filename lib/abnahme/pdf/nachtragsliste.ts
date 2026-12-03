import { PDFDocument, type PDFPage } from "pdf-lib";
import { formatStunden, summeJeMitarbeiter, summeStunden, type NachtragZeit } from "../nachtraege.ts";
import { A4, betteJpg, bettePng, brass, ink, ladeFonts, line, muted, Seiten, umbrechen, type FontLoader } from "./common.ts";
import { zeichneLogo } from "./logo.ts";

export type NachtragslisteDaten = {
  kommissionNr: string;
  kunde: string;
  titel: string;
  erstelltAm: string; // schon formatiert
  nachtraege: { nr?: string; text: string; ort: string; erledigt: boolean; foto: { bytes: Uint8Array; mime: string } | null; zeiten: NachtragZeit[] }[];
};

const M = 48;

/** Interne Nachtragsliste (A4 hoch): Nachträge der Abnahme mit Mitarbeitern, Stunden und Summen. Nur intern, nicht für den Kunden. */
export async function erzeugeNachtragslistePdf(d: NachtragslisteDaten, fonts: FontLoader): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const f = await ladeFonts(pdf, fonts);
  pdf.setTitle(`Nachtragsliste ${d.kommissionNr} ${d.kunde}`.trim());
  pdf.setCreator("Schlutte");
  const kopfErste = (page: PDFPage): number => {
    const top = A4.h - M;
    zeichneLogo(page, M, top, 100, ink, brass);
    page.drawText("SCHLUTTE / ABNAHME / INTERN", { x: M, y: top - 44, font: f.regular, size: 8, color: brass });
    page.drawText("Nachtragsliste", { x: M, y: top - 68, font: f.light, size: 22, color: ink });
    const z = [d.kommissionNr ? `Kommission ${d.kommissionNr}` : "Ohne Kommission", d.kunde, d.titel, `Stand ${d.erstelltAm}`].filter(Boolean);
    z.forEach((t, i) => page.drawText(t, { x: M, y: top - 88 - i * 13, font: f.regular, size: 10, color: i === 0 ? ink : muted }));
    return top - 100 - z.length * 13;
  };
  const kopfFolge = (page: PDFPage): number => {
    page.drawText(`Nachtragsliste · ${d.kommissionNr} · ${d.kunde}`, { x: M, y: A4.h - 30, font: f.regular, size: 8, color: muted });
    page.drawLine({ start: { x: M, y: A4.h - 36 }, end: { x: A4.w - M, y: A4.h - 36 }, thickness: 0.5, color: line });
    return A4.h - 60;
  };
  const s = new Seiten(pdf, A4, M, 54, 56, (page, nr) => (nr === 1 ? kopfErste(page) : kopfFolge(page)));
  const text = (t: string, font: typeof f.regular, size: number, farbe = ink, x = M, breite = s.width) => {
    for (const z of umbrechen(t, font, size, breite)) {
      s.platz(size * 1.3);
      s.page.drawText(z, { x, y: s.y - size, font, size, color: farbe });
      s.nachUnten(size * 1.3);
    }
  };

  const alleZeiten = d.nachtraege.flatMap((n) => n.zeiten);
  d.nachtraege.forEach((n, i) => {
    s.platz(70);
    s.page.drawLine({ start: { x: M, y: s.y }, end: { x: A4.w - M, y: s.y }, thickness: 0.5, color: line });
    s.nachUnten(12);
    s.page.drawText(n.nr || `#${i + 1}`, { x: M, y: s.y - 10, font: f.regular, size: 10, color: brass });
    const x = M + 36;
    const b = s.width - 36;
    const kopf = n.erledigt ? "erledigt" : "offen";
    s.page.drawText(kopf, { x: A4.w - M - f.regular.widthOfTextAtSize(kopf, 8), y: s.y - 9, font: f.regular, size: 8, color: n.erledigt ? ink : brass });
    text(n.text, f.regular, 10.5, ink, x, b - 50);
    if (n.ort) text(n.ort, f.regular, 9, muted, x, b);
    s.nachUnten(4);
    if (n.zeiten.length === 0) text("Noch keine Stunden erfasst.", f.light, 9, muted, x, b);
    for (const z of n.zeiten) {
      s.platz(14);
      const zeile = `${z.employeeName}${z.datum ? ` · ${z.datum.split("-").reverse().join(".")}` : ""}${z.notiz ? ` · ${z.notiz}` : ""}`;
      s.page.drawText(zeile.length > 70 ? `${zeile.slice(0, 69)}…` : zeile, { x, y: s.y - 9, font: f.regular, size: 9, color: ink });
      const h = formatStunden(z.stunden);
      s.page.drawText(h, { x: A4.w - M - f.regular.widthOfTextAtSize(h, 9), y: s.y - 9, font: f.regular, size: 9, color: ink });
      s.nachUnten(13);
    }
    if (n.zeiten.length > 1) {
      s.platz(14);
      const h = `Summe ${formatStunden(summeStunden(n.zeiten))}`;
      s.page.drawText(h, { x: A4.w - M - f.medium.widthOfTextAtSize(h, 9), y: s.y - 9, font: f.medium, size: 9, color: ink });
      s.nachUnten(13);
    }
    s.nachUnten(8);
  });
  return finalisiereMitFotos(pdf, s, f, d, alleZeiten);
}

async function finalisiereMitFotos(
  pdf: PDFDocument,
  s: Seiten,
  f: Awaited<ReturnType<typeof ladeFonts>>,
  d: NachtragslisteDaten,
  alleZeiten: NachtragZeit[]
): Promise<Uint8Array> {
  // Fotos der Nachträge im Anschluss (eine kleine Galerie), damit die Liste selbst kompakt bleibt.
  const mitFoto = d.nachtraege.map((n, i) => ({ n, i })).filter((x) => x.n.foto);
  if (mitFoto.length) {
    s.platz(160);
    s.page.drawText("FOTOS", { x: M, y: s.y - 8, font: f.regular, size: 8, color: brass });
    s.nachUnten(20);
    for (const { n, i } of mitFoto) {
      const img = n.foto!.mime.includes("png") ? await bettePng(pdf, n.foto!.bytes) : await betteJpg(pdf, n.foto!.bytes);
      if (!img) continue;
      const bw = Math.min(220, img.width);
      const sc = bw / img.width;
      const bh = img.height * sc;
      s.platz(bh + 24);
      s.page.drawText(n.nr || `#${i + 1}`, { x: M, y: s.y - 9, font: f.regular, size: 9, color: brass });
      s.page.drawImage(img, { x: M + 36, y: s.y - bh, width: bw, height: bh });
      s.nachUnten(bh + 12);
    }
  }

  // Gesamtsummen
  s.platz(40 + summeJeMitarbeiter(alleZeiten).length * 14);
  s.page.drawLine({ start: { x: M, y: s.y }, end: { x: A4.w - M, y: s.y }, thickness: 1, color: ink });
  s.nachUnten(14);
  s.page.drawText("GESAMT JE MITARBEITER", { x: M, y: s.y - 8, font: f.regular, size: 8, color: brass });
  s.nachUnten(18);
  for (const m of summeJeMitarbeiter(alleZeiten)) {
    s.platz(14);
    s.page.drawText(m.name, { x: M, y: s.y - 9, font: f.regular, size: 10, color: ink });
    const h = formatStunden(m.stunden);
    s.page.drawText(h, { x: A4.w - M - f.regular.widthOfTextAtSize(h, 10), y: s.y - 9, font: f.regular, size: 10, color: ink });
    s.nachUnten(14);
  }
  s.platz(20);
  const g = `Gesamt ${formatStunden(summeStunden(alleZeiten))}`;
  s.page.drawText(g, { x: A4.w - M - f.medium.widthOfTextAtSize(g, 11), y: s.y - 11, font: f.medium, size: 11, color: ink });

  // Fußzeile mit Seitenzahl
  s.pages.forEach((p, i) => {
    const z = `Seite ${i + 1} von ${s.pages.length} · intern`;
    p.drawText(z, { x: A4.w - M - f.regular.widthOfTextAtSize(z, 8), y: 28, font: f.regular, size: 8, color: muted });
  });
  return pdf.save();
}
