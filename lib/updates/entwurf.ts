/**
 * Vorbefüllung der Update-Mail (/admin/updates): welche Versionen, welche Punkte. Rein, getestet in entwurf.test.ts.
 *
 * Quelle je Version: `mail` → sonst `highlights` („Titel: Text“) → sonst nichts („ohne Mailtext“). Die technische
 * `changes`-Liste wird nie genommen. `mail: []` heißt „bewusst kein Mailpunkt“ (nur Büro/Admin/Technik).
 */
import type { ChangelogEntry, MailPunkt } from "../changelog.ts";
import { compareSemver } from "../utils.ts";

/** Ältester Eintrag, der in der Auswahl erscheint (ab hier wurden `mail`-Punkte gepflegt). */
export const MAIL_AB_VERSION = "1.11.0";

export const STANDARD_EINLEITUNG = "in der Schlutte hat sich Folgendes geändert:";

export type MailQuelle = "mail" | "highlights" | "keinPunkt" | "ohneMailtext";

export type VersionMailInfo = {
  version: string;
  date: string;
  quelle: MailQuelle;
  punkte: MailPunkt[];
};

/** Bereich für Punkte ohne eigenen Bereich; steht in der Mail immer als letzter Abschnitt. */
export const BEREICH_ALLGEMEIN = "Allgemein";

/** Kennzeichen einer Überschrift im Textfeld und in den gespeicherten Punkten: „# Abnahme“. */
export const UEBERSCHRIFT = "# ";

const normPunkt = (p: string | MailPunkt): MailPunkt =>
  typeof p === "string"
    ? { bereich: BEREICH_ALLGEMEIN, text: p.trim() }
    : { bereich: p.bereich.trim() || BEREICH_ALLGEMEIN, text: p.text.trim() };

export function mailPunkteVon(e: Pick<ChangelogEntry, "mail" | "highlights">): { quelle: MailQuelle; punkte: MailPunkt[] } {
  if (e.mail) {
    const punkte = e.mail.map(normPunkt).filter((p) => p.text);
    return punkte.length ? { quelle: "mail", punkte } : { quelle: "keinPunkt", punkte: [] };
  }
  const hl = (e.highlights ?? [])
    .map((h) => [h.title.trim(), h.text.trim()].filter(Boolean).join(": "))
    .filter(Boolean)
    .map((text) => ({ bereich: BEREICH_ALLGEMEIN, text }));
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

/**
 * Punkte der gewählten Versionen, nach Bereich gruppiert: Bereiche in der Reihenfolge ihres ersten Auftretens
 * (neueste Version zuerst), „Allgemein“ immer zuletzt. Jeder Bereich beginnt mit einer Zeile „# Bereich“; gibt es
 * nur „Allgemein“, entfällt die Überschrift. Dubletten (gleicher Text) nur einmal.
 */
export function punkteFuer(infos: readonly VersionMailInfo[], auswahl: readonly string[]): string[] {
  const gewaehlt = new Set(auswahl);
  const gesehen = new Set<string>();
  const gruppen = new Map<string, string[]>();
  for (const i of infos) {
    if (!gewaehlt.has(i.version)) continue;
    for (const p of i.punkte) {
      const k = vergleichsform(p.text);
      if (!k || gesehen.has(k)) continue;
      gesehen.add(k);
      const liste = gruppen.get(p.bereich) ?? [];
      liste.push(p.text);
      gruppen.set(p.bereich, liste);
    }
  }
  const bereiche = [...gruppen.keys()].filter((b) => b !== BEREICH_ALLGEMEIN);
  if (gruppen.has(BEREICH_ALLGEMEIN)) bereiche.push(BEREICH_ALLGEMEIN);
  if (bereiche.length === 1 && bereiche[0] === BEREICH_ALLGEMEIN) return gruppen.get(BEREICH_ALLGEMEIN)!;
  return bereiche.flatMap((b) => [`${UEBERSCHRIFT}${b}`, ...gruppen.get(b)!]);
}

export const istUeberschrift = (zeile: string) => zeile.startsWith(UEBERSCHRIFT.trim());

/** Punkte → Inhalt des Textfelds (Leerzeile vor jeder Überschrift außer der ersten). */
export function punkteAlsText(punkte: readonly string[]): string {
  return punkte.map((p, i) => (i > 0 && istUeberschrift(p) ? `\n${p}` : p)).join("\n");
}

/** „TT.MM.JJJJ“ in deutscher Zeit (auch auf Servern in UTC). */
export function datumDe(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
}

export function standardBetreff(d: Date = new Date()): string {
  return `Schlutte – was ist neu (${datumDe(d)})`;
}

/**
 * Textfeld → Punkte. Ein Punkt je Zeile, führende „•“/„-“ werden entfernt. Zeilen mit „#“ am Anfang sind
 * Überschriften und werden einheitlich als „# Bereich“ gespeichert.
 */
export function punkteAusText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((z) => {
      const t = z.trim();
      if (t.startsWith("#")) {
        const titel = t.replace(/^#+\s*/, "").trim();
        return titel ? `${UEBERSCHRIFT}${titel}` : "";
      }
      return t.replace(/^(?:[•\-–*]\s*)/, "").trim();
    })
    .filter(Boolean);
}
