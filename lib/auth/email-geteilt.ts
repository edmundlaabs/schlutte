/**
 * Geteilte E-Mail-Adressen unter Mitarbeitern – die eine Regel für „gehört diese Adresse nur einem Mitarbeiter?“.
 * Genutzt von `emailSharedWithOthers` (Login sperren/löschen, lib/data/auth-admin.ts) und von den Update-Mails
 * (Empfängerliste). Rein, ohne Server-Abhängigkeit, getestet in email-geteilt.test.ts.
 */

export type MitarbeiterAdresse = { id: string; email?: string | null; is_active?: boolean | null };

/** Vergleichsform einer Adresse: ohne Leerzeichen, klein geschrieben. Leer = keine Adresse. */
export function normalisiereEmail(email: string | null | undefined): string {
  return (email ?? "").replace(/\s+/g, "").toLowerCase();
}

/**
 * Teilt sich ein anderer Mitarbeiter (außer `exceptId`) dieselbe Adresse (Groß-/Kleinschreibung und Leerzeichen egal)?
 * `onlyActive`: nur aktive Mitarbeiter zählen.
 */
export function emailGeteiltMit(
  email: string | null | undefined,
  exceptId: string,
  mitarbeiter: readonly MitarbeiterAdresse[],
  onlyActive: boolean
): boolean {
  const ziel = normalisiereEmail(email);
  if (!ziel) return false;
  return mitarbeiter.some(
    (m) => m.id !== exceptId && normalisiereEmail(m.email) === ziel && (!onlyActive || m.is_active !== false)
  );
}
