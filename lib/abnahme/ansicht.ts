import type { Raum } from "./types.ts";

/**
 * Ansicht der Begehung ⇄ URL-Hash. Räume werden über ihre ID adressiert (`#raum-<raumId>`), nicht über den Index:
 * Die Reihenfolge von `doc.raeume` ändert sich durch Sync, Abgleich, Löschen/Hinzufügen und die Etagen-Gruppierung.
 * Alte Hashes der Form `#raum-<index>` werden weiter gelesen (Index in `doc.raeume`).
 */
export type View = { art: "uebersicht" } | { art: "raum"; raumId: string } | { art: "abschluss" } | { art: "offen" } | { art: "wuensche" };

export function viewAusHash(hash: string, raeume: Pick<Raum, "id">[]): View {
  if (hash === "#abschluss") return { art: "abschluss" };
  if (hash === "#offen") return { art: "offen" };
  if (hash === "#wuensche") return { art: "wuensche" };
  const m = /^#raum-(.+)$/.exec(hash);
  if (!m) return { art: "uebersicht" };
  const wert = m[1];
  const perId = raeume.find((r) => r.id === wert);
  if (perId) return { art: "raum", raumId: perId.id };
  if (/^\d+$/.test(wert)) {
    const r = raeume[Number(wert)];
    if (r) return { art: "raum", raumId: r.id };
  }
  return { art: "uebersicht" };
}

export const hashFuer = (v: View): string => (v.art === "abschluss" ? "#abschluss" : v.art === "offen" ? "#offen" : v.art === "wuensche" ? "#wuensche" : v.art === "raum" ? `#raum-${v.raumId}` : "");

/** Nachbar in der angezeigten Reihenfolge: vor dem ersten Raum → Übersicht, nach dem letzten → Abschluss. */
export function nachbarView(reihenfolge: Pick<Raum, "id">[], raumId: string, schritt: -1 | 1): View {
  const i = reihenfolge.findIndex((r) => r.id === raumId);
  if (i < 0) return { art: "uebersicht" };
  const j = i + schritt;
  if (j < 0) return { art: "uebersicht" };
  if (j >= reihenfolge.length) return { art: "abschluss" };
  return { art: "raum", raumId: reihenfolge[j].id };
}

/** Wisch-Auswertung: nur klare horizontale Wischer (|dx| > 90 und deutlich größer als |dy|). */
export function wischRichtung(dx: number, dy: number): -1 | 1 | 0 {
  if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 2) return dx < 0 ? 1 : -1;
  return 0;
}
