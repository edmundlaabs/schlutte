/**
 * Vorbefüllung der Update-Mail (/admin/updates): welche Versionen, welche Punkte. Rein, getestet in entwurf.test.ts.
 *
 * Quelle je Version: `mail` → sonst `highlights` („Titel: Text“) → sonst nichts („ohne Mailtext“). Die technische
 * `changes`-Liste wird nie genommen. `mail: []` heißt „bewusst kein Mailpunkt“ (nur Büro/Admin/Technik).
 */
import type { ChangelogEntry } from "../changelog.ts";
import { compareSemver } from "../utils.ts";

/** Ältester Eintrag, der in der Auswahl erscheint (ab hier wurden `mail`-Punkte gepflegt). */
export const MAIL_AB_VERSION = "1.11.0";

export const STANDARD_EINLEITUNG = "in der Schlutte hat sich Folgendes geändert:";

export type MailQuelle = "mail" | "highlights" | "keinPunkt" | "ohneMailtext";

export type VersionMailInfo = {
  version: string;
  date: string;
  quelle: MailQuelle;
  punkte: string[];
};

export function mailPunkteVon(e: Pick<ChangelogEntry, "mail" | "highlights">): { quelle: MailQuelle; punkte: string[] } {
  if (e.mail) {
    const punkte = e.mail.map((p) => p.trim()).filter(Boolean);
    return punkte.length ? { quelle: "mail", punkte } : { quelle: "keinPunkt", punkte: [] };
  }
  const hl = (e.highlights ?? [])
    .map((h) => [h.title.trim(), h.text.trim()].filter(Boolean).join(": "))
    .filter(Boolean);
  if (hl.length) return { quelle: "highlights", punkte: hl };
  return { quelle: "ohneMailtext", punkte: [] };
}

/** Versionen für die Auswahl, neueste zuerst, ab `abVersion`. */
export function versionenFuerAuswahl(changelog: readonly ChangelogEntry[], abVersion = MAIL_AB_VERSION): VersionMailInfo[] {
  return changelog
    .filter((e) => compareSemver(e.version, abVersion) >= 0)
    .slice()
    .sort((a, b) => compareSemver(b.version, a.version))
    .map((e) => ({ version: e.version, date: e.date, ...mailPunkteVon(e) }));
}

/**
 * Standard-Auswahl: alle Versionen nach der höchsten bereits versendeten. Gab es noch keinen Versand, die Versionen
 * des jüngsten Tages (sonst käme beim ersten Mal der ganze Verlauf in eine Mail).
 */
export function standardAuswahl(infos: readonly VersionMailInfo[], bereitsVersendet: readonly string[]): string[] {
  const hoechste = bereitsVersendet.reduce<string | null>((m, v) => (m === null || compareSemver(v, m) > 0 ? v : m), null);
  if (hoechste) return infos.filter((i) => compareSemver(i.version, hoechste) > 0).map((i) => i.version);
  const juengsterTag = infos[0]?.date;
  return infos.filter((i) => i.date === juengsterTag).map((i) => i.version);
}

const vergleichsform = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** Punkte der gewählten Versionen, neueste Version zuerst, Dubletten (gleicher Text) nur einmal. */
export function punkteFuer(infos: readonly VersionMailInfo[], auswahl: readonly string[]): string[] {
  const gewaehlt = new Set(auswahl);
  const gesehen = new Set<string>();
  const out: string[] = [];
  for (const i of infos) {
    if (!gewaehlt.has(i.version)) continue;
    for (const p of i.punkte) {
      const k = vergleichsform(p);
      if (!k || gesehen.has(k)) continue;
      gesehen.add(k);
      out.push(p.trim());
    }
  }
  return out;
}

/** „TT.MM.JJJJ“ in deutscher Zeit (auch auf Servern in UTC). */
export function datumDe(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
}

export function standardBetreff(d: Date = new Date()): string {
  return `Schlutte – was ist neu (${datumDe(d)})`;
}

/** Textfeld (ein Punkt je Zeile, führende „•“/„-“ werden entfernt) → Punkte. */
export function punkteAusText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((z) => z.replace(/^\s*(?:[•\-–*]\s*)/, "").trim())
    .filter(Boolean);
}
