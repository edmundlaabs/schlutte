import { maengelVon, relevantePositionen } from "./logic.ts";
import type { ProtokollDoc, Verantwortlich } from "./types.ts";

/**
 * Behebungsliste: alle Punkte eines abgeschlossenen Protokolls im Status „Mangel“, „fehlt“ und „nicht prüfbar“.
 * Das Protokoll selbst bleibt gesperrt; Zuordnung (intern/extern) und „behoben“ stehen in `abnahme_behebung`.
 */
export type BehebungArt = "mangel" | "fehlt" | "nicht_pruefbar";

export type BehebungPunkt = {
  punktKey: string;
  positionId: string;
  pruefpunktId: string | null;
  /** Mangel-Datensatz (für Fotos). Bei Altschlüsseln „Position|Prüfpunkt“ null – dann gilt der erste Mangel des Punkts. */
  mangelId: string | null;
  art: BehebungArt;
  raum: string;
  titel: string;
  bemerkung: string;
  frist: string;
  verantwortlich: Verantwortlich | null;
  firma: string;
  behobenAt: string | null;
  sort: number;
};

/**
 * Schlüssel einer Zeile der Behebungsliste (eindeutig je Protokoll):
 * - `Position|Prüfpunkt` für den ersten (bis 1.11 einzigen) Mangel eines Punkts und für „nicht prüfbar“ – so bleiben alle
 *   bestehenden Zeilen samt Stand (behoben, verantwortlich, Firma) gültig;
 * - `Position|Prüfpunkt|MangelId` für jeden weiteren Mangel am selben Punkt (seit 1.12.0).
 */
export const punktKey = (positionId: string, pruefpunktId: string | null, mangelId?: string | null): string =>
  `${positionId}|${pruefpunktId ?? ""}${mangelId ? `|${mangelId}` : ""}`;

/** Zerlegt einen Schlüssel (alt: zwei Teile, neu: drei Teile). */
export function zerlegePunktKey(key: string): { positionId: string; pruefpunktId: string | null; mangelId: string | null } {
  const [positionId = "", pruef = "", mangel = ""] = key.split("|");
  return { positionId, pruefpunktId: pruef || null, mangelId: mangel || null };
}

/** Mangel-ID einer Zeile: aus dem Schlüssel, sonst (Altschlüssel) der erste Mangel des Punkts. */
export function mangelIdFuer(doc: ProtokollDoc, p: Pick<BehebungPunkt, "positionId" | "pruefpunktId" | "mangelId">): string | null {
  if (p.mangelId) return p.mangelId;
  return maengelVon(doc, { positionId: p.positionId, pruefpunktId: p.pruefpunktId })[0]?.id ?? null;
}

const ARTEN = new Set(["mangel", "fehlt", "nicht_pruefbar"]);

/** Leitet die Punkte aus dem Protokoll ab (Reihenfolge: Raum, Position, Prüfpunkt). */
export function baueBehebungsPunkte(doc: ProtokollDoc): BehebungPunkt[] {
  const raumSort = new Map(doc.raeume.map((r) => [r.id, r.sort]));
  const raumName = new Map(doc.raeume.map((r) => [r.id, `${r.etage.trim() ? `${r.etage.trim()} · ` : ""}${r.name}`]));
  const pos = relevantePositionen(doc).sort((a, b) => (raumSort.get(a.raumId ?? "") ?? 1e9) - (raumSort.get(b.raumId ?? "") ?? 1e9) || a.sort - b.sort);
  const out: BehebungPunkt[] = [];
  const nimm = (p: (typeof pos)[number], k: (typeof pos)[number]["pruefpunkte"][number] | null, status: string) => {
    if (!ARTEN.has(status)) return;
    // Seit 1.12.0 kann ein Punkt mehrere Mängel haben: je Mangel eine Zeile (der erste mit dem bisherigen Schlüssel).
    const liste = status === "nicht_pruefbar" ? [] : maengelVon(doc, { positionId: p.id, pruefpunktId: k?.id ?? null });
    const zeilen = liste.length ? liste : [undefined];
    zeilen.forEach((m, i) => {
      const standard = /^(fehlt|missing)$/i.test((m?.text ?? "").trim());
      const basisTitel = `${p.nr ? `${p.nr} ` : ""}${p.titel}${k ? ` – ${k.textDe}` : ""}`.trim();
      out.push({
        punktKey: punktKey(p.id, k?.id ?? null, i > 0 ? m!.id : null), positionId: p.id, pruefpunktId: k?.id ?? null, mangelId: m?.id ?? null,
        art: status as BehebungArt,
        raum: raumName.get(p.raumId ?? "") ?? "", titel: zeilen.length > 1 ? `${basisTitel} (${i + 1}/${zeilen.length})` : basisTitel,
        bemerkung: standard ? "" : m?.text ?? (k?.bemerkung ?? p.bemerkung ?? ""), frist: m?.frist ?? "",
        verantwortlich: m?.verantwortlich ?? (status === "nicht_pruefbar" ? null : "intern"), firma: m?.verantwortlichFirma ?? "", behobenAt: null, sort: out.length,
      });
    });
  };
  for (const p of pos) {
    if (p.pruefpunkte.length === 0) nimm(p, null, p.status);
    else for (const k of p.pruefpunkte) nimm(p, k, k.status);
  }
  return out;
}

export type BehebungGruppen = { intern: BehebungPunkt[]; extern: BehebungPunkt[]; offen: BehebungPunkt[] };

/** Gruppiert nach Verantwortlich; „offen“ = noch nicht zugeordnet. Nicht prüfbare Punkte sind nie zugeordnet (kein Mangel). */
export function gruppiereBehebung(punkte: BehebungPunkt[]): BehebungGruppen {
  const g: BehebungGruppen = { intern: [], extern: [], offen: [] };
  for (const p of punkte) (p.verantwortlich === "intern" ? g.intern : p.verantwortlich === "extern" ? g.extern : g.offen).push(p);
  return g;
}

export const anzahlOffen = (punkte: BehebungPunkt[]): number => punkte.filter((p) => !p.behobenAt).length;

// ─── Datenbankzeilen ─────────────────────────────────────────────────────────

type Row = Record<string, unknown>;
const nn = (s: string): string | null => (s.trim() === "" ? null : s.trim());
const s = (v: unknown): string => (typeof v === "string" ? v : "");

export function punktZuRow(protokollId: string, p: BehebungPunkt): Row {
  return {
    protokoll_id: protokollId, punkt_key: p.punktKey, art: p.art, raum: nn(p.raum), titel: p.titel, bemerkung: nn(p.bemerkung),
    frist: nn(p.frist), verantwortlich: p.verantwortlich, firma: nn(p.firma), sort: p.sort,
  };
}

export function rowZuPunkt(r: Row): BehebungPunkt {
  const k = zerlegePunktKey(s(r.punkt_key));
  return {
    punktKey: s(r.punkt_key), positionId: k.positionId, pruefpunktId: k.pruefpunktId, mangelId: k.mangelId,
    art: r.art === "fehlt" ? "fehlt" : r.art === "nicht_pruefbar" ? "nicht_pruefbar" : "mangel",
    raum: s(r.raum), titel: s(r.titel), bemerkung: s(r.bemerkung), frist: s(r.frist),
    // Ohne Zuordnung gilt Mangel/fehlt als „intern“ (nur Anzeige, die Zeile wird nicht verändert); extern wird bewusst gesetzt.
    verantwortlich: r.verantwortlich === "extern" ? "extern" : r.verantwortlich === "intern" || r.art !== "nicht_pruefbar" ? "intern" : null,
    firma: s(r.firma), behobenAt: typeof r.behoben_at === "string" ? r.behoben_at : null, sort: Number(r.sort ?? 0),
  };
}
