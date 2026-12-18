/**
 * Abnahme → Gerda (1.27.0): Aus der Mängelliste eines abgeschlossenen Protokolls wird eine Gerda-Hauptaufgabe mit je einer
 * Teilaufgabe pro Punkt. Rein (ohne Datenbank), getestet in uebertragung.test.ts. Geschrieben wird in
 * `abnahme_gerda_uebertragen()` (eine Transaktion, Sperre je Protokoll, Unique je Behebungspunkt).
 */
import type { BehebungArt, BehebungPunkt } from "../abnahme/behebung.ts";

export const ART_LABEL: Record<BehebungArt, string> = { mangel: "Mangel", fehlt: "Fehlt", nicht_pruefbar: "Nicht prüfbar" };

export type UebertragProtokoll = {
  id: string;
  status: string;
  kommissionNr: string;
  kunde: string;
  projekt: string;
  titel: string;
  /** Datum der Abnahme (ISO); leer → Anlagedatum. */
  datum: string | null;
  mitarbeiterId: string | null;
  mitarbeiterName: string;
};

/** Durchführender Mitarbeiter mit seiner Gerda-Zuordnung (null = keine). */
export type UebertragMitarbeiter = { id: string; name: string; gerdaPerson: string | null } | null;

export type Ausgelassen = { punkt: BehebungPunkt; grund: "extern" | "behoben" | "schon_uebertragen" };

export type UebertragVorschau = {
  /** Gesetzt = Übertragung nicht möglich (klare Meldung). */
  blockiert: string | null;
  person: string | null;
  mitarbeiterName: string;
  /** Punkte, die jetzt übertragen würden. */
  neu: BehebungPunkt[];
  ausgelassen: Ausgelassen[];
  /** Schon übertragene Punkte (zählt für „x neue Punkte hinzufügen“). */
  bereitsUebertragen: number;
};

/** Punkte mit Art Mangel/Fehlt/Nicht prüfbar, nicht extern, nicht behoben, noch nicht verknüpft. */
export function erstelleVorschau(args: {
  protokoll: UebertragProtokoll;
  punkte: readonly BehebungPunkt[];
  verknuepft: ReadonlySet<string>;
  mitarbeiter: UebertragMitarbeiter;
}): UebertragVorschau {
  const { protokoll, punkte, verknuepft, mitarbeiter } = args;
  const ausgelassen: Ausgelassen[] = [];
  const neu: BehebungPunkt[] = [];
  let bereits = 0;
  for (const p of punkte) {
    if (p.id && verknuepft.has(p.id)) {
      bereits++;
      continue;
    }
    if (p.verantwortlich === "extern") ausgelassen.push({ punkt: p, grund: "extern" });
    else if (p.behobenAt) ausgelassen.push({ punkt: p, grund: "behoben" });
    else if (p.id) neu.push(p);
  }
  neu.sort((a, b) => a.sort - b.sort);
  const basis = { person: mitarbeiter?.gerdaPerson ?? null, mitarbeiterName: mitarbeiter?.name || protokoll.mitarbeiterName, neu, ausgelassen, bereitsUebertragen: bereits };
  let blockiert: string | null = null;
  if (protokoll.status !== "abgeschlossen") blockiert = "Das Protokoll ist noch nicht abgeschlossen. Die Mängelliste entsteht erst beim Abschluss.";
  else if (!protokoll.mitarbeiterId || !mitarbeiter) blockiert = "Im Protokoll ist kein durchführender Mitarbeiter eingetragen. Bitte zuerst zuweisen.";
  else if (!mitarbeiter.gerdaPerson)
    blockiert = `${mitarbeiter.name || "Der durchführende Mitarbeiter"} ist noch keiner Gerda-Person zugeordnet. Ein Admin kann das unter Mitarbeiter → Bearbeiten nachholen.`;
  else if (neu.length === 0)
    blockiert = bereits > 0 ? "Alle übertragbaren Punkte sind schon in Gerda." : "Keine übertragbaren Punkte (nur extern verantwortete oder bereits behobene).";
  return { ...basis, blockiert };
}

/** Knopf-Beschriftung: erst „In Gerda übertragen“, danach „x neue Punkte zu Gerda hinzufügen“ bzw. „In Gerda“. */
export function knopfText(v: Pick<UebertragVorschau, "neu" | "bereitsUebertragen">): string {
  if (v.bereitsUebertragen === 0) return "In Gerda übertragen";
  if (v.neu.length === 0) return "In Gerda übertragen ✓";
  return `${v.neu.length} ${v.neu.length === 1 ? "neuen Punkt" : "neue Punkte"} zu Gerda hinzufügen`;
}

const tt = (iso: string | null | undefined): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
};

/** Datum (YYYY-MM-DD) in Europe/Berlin. */
export function berlinerDatum(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export type GerdaZeile = {
  id: string;
  person: string;
  kommissions_nummer: string;
  kunde: string;
  bezeichnung: string;
  aufgabe: string;
  eingetragen_am: string;
  created_at: string;
};
export type GerdaTeilZeile = GerdaZeile & { behebung_id: string; deadline: string; sort_order: number };

/** Hauptaufgabe: „Mängel Abnahme {TT.MM.JJJJ}{ – Titel}“, Aufgabe = Projekt + Link zur Mängelliste. */
export function baueHauptaufgabe(p: UebertragProtokoll, person: string, opt: { id: string; jetzt: Date; behebungLink: string }): GerdaZeile {
  const datum = tt(p.datum ?? "") || tt(opt.jetzt.toISOString());
  const titel = p.titel.trim();
  const projekt = p.projekt.trim();
  return {
    id: opt.id,
    person,
    kommissions_nummer: p.kommissionNr.trim(),
    kunde: p.kunde.trim(),
    bezeichnung: `Mängel Abnahme ${datum}${titel ? ` – ${titel}` : ""}`,
    aufgabe: [projekt, `Mängelliste: ${opt.behebungLink}`].filter(Boolean).join("\n"),
    eingetragen_am: berlinerDatum(opt.jetzt),
    created_at: opt.jetzt.toISOString(),
  };
}

/** Teilaufgabe: „{Raum} – {Titel}“, Aufgabe = Art + Bemerkung, Frist des Punkts, Reihenfolge der Mängelliste. */
export function baueTeilaufgabe(p: BehebungPunkt, haupt: GerdaZeile, opt: { id: string }): GerdaTeilZeile {
  const raum = p.raum.trim();
  const bemerkung = p.bemerkung.trim();
  return {
    id: opt.id,
    behebung_id: p.id ?? "",
    person: haupt.person,
    kommissions_nummer: haupt.kommissions_nummer,
    kunde: haupt.kunde,
    bezeichnung: raum ? `${raum} – ${p.titel.trim()}` : p.titel.trim(),
    aufgabe: bemerkung ? `${ART_LABEL[p.art]}: ${bemerkung}` : ART_LABEL[p.art],
    deadline: /^\d{4}-\d{2}-\d{2}$/.test(p.frist.trim()) ? p.frist.trim() : "",
    sort_order: p.sort,
    eingetragen_am: haupt.eingetragen_am,
    created_at: haupt.created_at,
  };
}

export function grundText(g: Ausgelassen["grund"]): string {
  return g === "extern" ? "extern verantwortet" : g === "behoben" ? "bereits behoben" : "schon in Gerda";
}

export { tt as datumTT };
