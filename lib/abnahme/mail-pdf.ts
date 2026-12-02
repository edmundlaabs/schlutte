/**
 * Mail-PDF: eine eigene, komprimierte Fassung des Protokolls nur für den Versand.
 * Das interne PDF und der OnePager bleiben unkomprimiert. Reine Logik (ohne Browser), damit testbar.
 */

export const MAIL_MAX_BYTES = 10 * 1024 * 1024;

export type MailStufe = { kante: number; qualitaet: number };

/** Erste Stufe = Zielqualität (längste Kante 1600 px, JPEG ca. 70 %); danach schrittweise kleiner. */
export const MAIL_STUFEN: readonly MailStufe[] = [
  { kante: 1600, qualitaet: 0.7 },
  { kante: 1400, qualitaet: 0.65 },
  { kante: 1200, qualitaet: 0.6 },
  { kante: 1000, qualitaet: 0.55 },
  { kante: 800, qualitaet: 0.5 },
  { kante: 640, qualitaet: 0.45 },
];

/** Zielgröße (Breite, Höhe) bei begrenzter längster Kante; vergrößert nie. */
export function zielGroesse(breite: number, hoehe: number, kante: number): { w: number; h: number } {
  const laengste = Math.max(breite, hoehe);
  if (!(laengste > 0) || laengste <= kante) return { w: Math.max(1, Math.round(breite)), h: Math.max(1, Math.round(hoehe)) };
  const f = kante / laengste;
  return { w: Math.max(1, Math.round(breite * f)), h: Math.max(1, Math.round(hoehe * f)) };
}

/**
 * Wählt Stufe für Stufe, bis die Größe passt. `baue` erzeugt das PDF für eine Stufe und gibt dessen Größe zurück.
 * Passt keine Stufe, gilt die kleinste (`passt: false`); der Server verschickt dann nur den Online-Link.
 */
export async function waehleMailStufe<T extends { size: number }>(
  baue: (stufe: MailStufe) => Promise<T>,
  limit = MAIL_MAX_BYTES,
  stufen: readonly MailStufe[] = MAIL_STUFEN
): Promise<{ ergebnis: T; stufe: MailStufe; passt: boolean }> {
  let letzte: { ergebnis: T; stufe: MailStufe } | null = null;
  for (const stufe of stufen) {
    const ergebnis = await baue(stufe);
    letzte = { ergebnis, stufe };
    if (ergebnis.size <= limit) return { ...letzte, passt: true };
  }
  return { ...letzte!, passt: false };
}
