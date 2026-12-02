import { findeMangel, relevantePositionen } from "./logic.ts";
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

export const punktKey = (positionId: string, pruefpunktId: string | null): string => `${positionId}|${pruefpunktId ?? ""}`;

const ARTEN = new Set(["mangel", "fehlt", "nicht_pruefbar"]);

/** Leitet die Punkte aus dem Protokoll ab (Reihenfolge: Raum, Position, Prüfpunkt). */
export function baueBehebungsPunkte(doc: ProtokollDoc): BehebungPunkt[] {
  const raumSort = new Map(doc.raeume.map((r) => [r.id, r.sort]));
  const raumName = new Map(doc.raeume.map((r) => [r.id, `${r.etage.trim() ? `${r.etage.trim()} · ` : ""}${r.name}`]));
  const pos = relevantePositionen(doc).sort((a, b) => (raumSort.get(a.raumId ?? "") ?? 1e9) - (raumSort.get(b.raumId ?? "") ?? 1e9) || a.sort - b.sort);
  const out: BehebungPunkt[] = [];
  const nimm = (p: (typeof pos)[number], k: (typeof pos)[number]["pruefpunkte"][number] | null, status: string) => {
    if (!ARTEN.has(status)) return;
    const m = findeMangel(doc, { positionId: p.id, pruefpunktId: k?.id ?? null });
    const standard = /^(fehlt|missing)$/i.test((m?.text ?? "").trim());
    out.push({
      punktKey: punktKey(p.id, k?.id ?? null), positionId: p.id, pruefpunktId: k?.id ?? null, art: status as BehebungArt,
      raum: raumName.get(p.raumId ?? "") ?? "", titel: `${p.nr ? `${p.nr} ` : ""}${p.titel}${k ? ` – ${k.textDe}` : ""}`.trim(),
      bemerkung: standard ? "" : m?.text ?? (k?.bemerkung ?? p.bemerkung ?? ""), frist: m?.frist ?? "",
      verantwortlich: m?.verantwortlich ?? (status === "nicht_pruefbar" ? null : "intern"), firma: m?.verantwortlichFirma ?? "", behobenAt: null, sort: out.length,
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
  const [positionId, pruef] = s(r.punkt_key).split("|");
  return {
    punktKey: s(r.punkt_key), positionId, pruefpunktId: pruef || null,
    art: r.art === "fehlt" ? "fehlt" : r.art === "nicht_pruefbar" ? "nicht_pruefbar" : "mangel",
    raum: s(r.raum), titel: s(r.titel), bemerkung: s(r.bemerkung), frist: s(r.frist),
    // Ohne Zuordnung gilt Mangel/fehlt als „intern“ (nur Anzeige, die Zeile wird nicht verändert); extern wird bewusst gesetzt.
    verantwortlich: r.verantwortlich === "extern" ? "extern" : r.verantwortlich === "intern" || r.art !== "nicht_pruefbar" ? "intern" : null,
    firma: s(r.firma), behobenAt: typeof r.behoben_at === "string" ? r.behoben_at : null, sort: Number(r.sort ?? 0),
  };
}
