import type { BehebungArt, BehebungPunkt } from "./behebung.ts";
import type { RegieMangel } from "./regie-logic.ts";
import type { Verantwortlich } from "./types.ts";

/**
 * Übernahme aus der Mängelliste in den Regiebericht (seit 1.18.0): Punkte aller abgeschlossenen Protokolle einer
 * Kommission (inkl. 2. Abnahme), gruppiert nach Protokoll und Raum. Ein Punkt, der schon in einer Regie-Zeile steht,
 * trägt `regie` (Bericht und Datum) und ist nicht erneut wählbar.
 */
export type RegieVerweis = { id: string; datum: string };

export type RegieMangelEintrag = RegieMangel & {
  protokollId: string;
  art: BehebungArt;
  verantwortlich: Verantwortlich | null;
  regie: RegieVerweis | null;
};

export type RegieMangelProtokoll = { id: string; titel: string; abgeschlossenAt: string | null; zweite: boolean };

export type RegieMangelGruppe = {
  protokoll: RegieMangelProtokoll;
  raeume: { raum: string; punkte: RegieMangelEintrag[] }[];
};

/** Gruppen in Protokoll-Reihenfolge (älteste zuerst), Räume in der Reihenfolge der Mängelliste. */
export function gruppiereRegieMaengel(
  protokolle: readonly RegieMangelProtokoll[],
  punkte: readonly (BehebungPunkt & { id: string; protokollId: string })[],
  verweise: ReadonlyMap<string, RegieVerweis>,
): RegieMangelGruppe[] {
  const sortiert = [...protokolle].sort((a, b) => (a.abgeschlossenAt ?? "").localeCompare(b.abgeschlossenAt ?? ""));
  const out: RegieMangelGruppe[] = [];
  for (const pr of sortiert) {
    const eigene = punkte.filter((p) => p.protokollId === pr.id).sort((a, b) => a.sort - b.sort);
    if (eigene.length === 0) continue;
    const raeume: RegieMangelGruppe["raeume"] = [];
    for (const p of eigene) {
      let r = raeume.find((x) => x.raum === p.raum);
      if (!r) raeume.push((r = { raum: p.raum, punkte: [] }));
      r.punkte.push({
        id: p.id, protokollId: pr.id, raum: p.raum, titel: p.titel, bemerkung: p.bemerkung, behobenAt: p.behobenAt,
        art: p.art, verantwortlich: p.verantwortlich, regie: verweise.get(p.id) ?? null,
      });
    }
    out.push({ protokoll: pr, raeume });
  }
  return out;
}

/**
 * Doppelschutz im Regie-Editor: gesperrt ist ein Punkt, der schon in diesem Bericht steht (lokal, auch unsynchronisiert)
 * oder laut Server in einem anderen Bericht. Steht er laut Server in *diesem* Bericht, die Zeile wurde lokal aber
 * gelöscht, ist er wieder frei.
 */
export function regieBelegung(p: Pick<RegieMangelEintrag, "id" | "regie">, regieId: string, lokalVerknuepft: ReadonlySet<string>): { frei: boolean; verweis: RegieVerweis | null } {
  if (lokalVerknuepft.has(p.id)) return { frei: false, verweis: null };
  if (p.regie && p.regie.id !== regieId) return { frei: false, verweis: p.regie };
  return { frei: true, verweis: null };
}

/** Datum (JJJJ-MM-TT) als TT.MM.JJJJ. */
export const deDatum = (d: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : d;
};
