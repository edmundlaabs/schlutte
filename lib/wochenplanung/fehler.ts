import { KEINE_BERECHTIGUNG } from "../data/db-ergebnis.ts";

/** Fehler mit einer Meldung für den Nutzer (deutsch, ohne Datenbanktext). */
export class PlanFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanFehler";
  }
}

/** Die Tabellen fehlen noch (Migration nicht ausgeführt). */
export class NichtEingerichtet extends PlanFehler {
  constructor() {
    super("Die Wochenplanung ist in der Datenbank noch nicht eingerichtet.");
    this.name = "NichtEingerichtet";
  }
}

type DbFehler = { code?: string | null; message?: string | null } | null | undefined;

export function planDbFehler(error: DbFehler, kontext: string): PlanFehler {
  const code = error?.code ?? "";
  if (["42P01", "42883", "PGRST202", "PGRST205"].includes(code)) return new NichtEingerichtet();
  if (code === "P0001") return new PlanFehler(error?.message ?? kontext);
  if (code === "42501") return new PlanFehler(`${kontext}: ${KEINE_BERECHTIGUNG}`);
  if (code === "23505") return new PlanFehler(`${kontext}: Diesen Eintrag gibt es schon.`);
  if (code.startsWith("23") || code.startsWith("22")) return new PlanFehler(`${kontext}: Ungültige Eingabe.`);
  console.error("Wochenplanung:", kontext, code, error?.message);
  return new PlanFehler(`${kontext}. Bitte erneut versuchen.`);
}
