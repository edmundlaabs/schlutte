/**
 * Vor- und Nachname von Mitarbeitern. In der Datenbank gibt es nur `employees.name` („Vorname Nachname“);
 * das Admin-Formular fragt beide Teile getrennt ab und setzt sie hier zusammen.
 */

/** Teilt einen gespeicherten Namen am letzten Leerzeichen („Anna Maria Muster“ → „Anna Maria“ / „Muster“). */
export function teileName(name: string | null | undefined): { vorname: string; nachname: string } {
  const n = (name ?? "").trim().replace(/\s+/g, " ");
  const i = n.lastIndexOf(" ");
  if (i < 0) return { vorname: n, nachname: "" };
  return { vorname: n.slice(0, i), nachname: n.slice(i + 1) };
}

/** Setzt Vor- und Nachname zusammen (getrimmt, Mehrfach-Leerzeichen zusammengefasst). */
export function setzeName(vorname: string, nachname: string): string {
  return [vorname, nachname].map((t) => t.trim().replace(/\s+/g, " ")).filter(Boolean).join(" ");
}

/** Hinweise für die Admin-Liste: nur bei aktiven Mitarbeitern. */
export function mitarbeiterHinweise(e: { name?: string | null; email?: string | null; is_active?: boolean | null }, emailIstTechnisch = false): string[] {
  if (e.is_active === false) return [];
  const out: string[] = [];
  if (!teileName(e.name).nachname) out.push("Nachname fehlt");
  if (!(e.email ?? "").trim() || emailIstTechnisch) out.push("E-Mail fehlt");
  return out;
}
