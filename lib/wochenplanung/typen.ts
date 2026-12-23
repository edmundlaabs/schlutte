export const PLANUNGSROLLEN = ["leitung", "vertretung", "av", "gf", "team"] as const;
export type Planungsrolle = (typeof PLANUNGSROLLEN)[number];

export const ROLLEN_TEXT: Record<Planungsrolle, string> = {
  leitung: "Leitung",
  vertretung: "Vertretung",
  av: "Arbeitsvorbereitung",
  gf: "Geschäftsführung",
  team: "Team",
};

export function istPlanungsrolle(v: unknown): v is Planungsrolle {
  return typeof v === "string" && (PLANUNGSROLLEN as readonly string[]).includes(v);
}

/** Kürzel des Testkontos: nie einplanen (die Datenbank sperrt es zusätzlich). */
export const TESTKONTO = "XXX";

export const STUFEN_TEXT = ["nicht qualifiziert", "Grundkenntnisse", "mit Unterstützung", "selbstständig", "Spezialist"] as const;

export type PlanPerson = {
  id: string;
  name: string;
  rolle: Planungsrolle | null;
  eingeplant: boolean;
  nurNotfall: boolean;
};

/** Eine Zeile je Wochentag. employeeId null = Standard für alle ohne eigenen Satz. Uhrzeiten „HH:MM“. */
export type Arbeitszeit = {
  employeeId: string | null;
  gueltigAb: string;
  /** 1 = Montag … 7 = Sonntag */
  wochentag: number;
  von: string;
  bis: string;
  pauseAb: string | null;
  pauseMin: number;
  nettoMin: number;
};

export type Kostenstelle = { id: string; nummer: string; bezeichnung: string | null; aktiv: boolean };
export type Qualifikation = { id: string; name: string; aktiv: boolean };
export type QualifikationStufe = { employeeId: string; qualifikationId: string; stufe: number };
export type Arbeitsgang = {
  id: string;
  name: string;
  kostenstelleId: string | null;
  zuordnungBestaetigt: boolean;
  qualifikationId: string | null;
  qualifikationKomplexId: string | null;
  aktiv: boolean;
};
export type Ressource = { id: string; name: string; art: "maschine" | "fahrzeug"; werk: 1 | 2 | null; aktiv: boolean };
