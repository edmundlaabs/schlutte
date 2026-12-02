/**
 * Mehrere Empfänger-Adressen. Gespeichert wird weiter eine Textspalte (`kunde_email`), jetzt kommagetrennt:
 * Eine einzelne Altadresse bleibt damit unverändert gültig, es ist keine Datenmigration nötig.
 */
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

export const istGueltigeEmail = (s: string): boolean => EMAIL.test(s.trim());

/** Zerlegt einen Text (Komma, Semikolon, Leerzeichen, Zeilenumbruch) in Adressen; Duplikate (ohne Groß-/Kleinschreibung) entfallen. */
export function parseEmails(text: string | null | undefined): string[] {
  const out: string[] = [];
  const gesehen = new Set<string>();
  for (const roh of (text ?? "").split(/[\s,;]+/)) {
    const a = roh.trim();
    if (!a || gesehen.has(a.toLowerCase())) continue;
    gesehen.add(a.toLowerCase());
    out.push(a);
  }
  return out;
}

export const joinEmails = (liste: string[]): string => parseEmails(liste.join(",")).join(", ");

/** Fügt eine Adresse hinzu; Ergebnis: neue Liste oder Fehlertext. */
export function fuegeEmailHinzu(liste: string[], eingabe: string): { liste: string[] } | { fehler: string } {
  const neu = parseEmails(eingabe);
  if (neu.length === 0) return { fehler: "Bitte eine E-Mail-Adresse eingeben." };
  const falsch = neu.find((a) => !istGueltigeEmail(a));
  if (falsch) return { fehler: `„${falsch}“ ist keine gültige E-Mail-Adresse.` };
  return { liste: parseEmails([...liste, ...neu].join(",")) };
}

/** Nur die gültigen Adressen einer Liste (für den Versand). */
export const gueltigeEmails = (text: string | null | undefined): string[] => parseEmails(text).filter(istGueltigeEmail);
