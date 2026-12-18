/**
 * Zuordnung Mitarbeiter ↔ Gerda-Person (1.27.0). Gerda kennt nur Vornamen („Tobi“, „Eddy“); der Admin ordnet einmal zu.
 * Beim ersten Anzeigen wird per Vorname vorbelegt – gültig erst mit Speichern. Rein, getestet in person.test.ts.
 */
import { teileName } from "../mitarbeiter-name.ts";

const norm = (s: string) => s.trim().toLocaleLowerCase("de").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Vorschlag für einen Mitarbeiter: genau gleicher Vorname, sonst eine Gerda-Person, deren Name der Anfang des Vornamens
 * ist („Tobi“ → „Tobias“, mind. 3 Zeichen). Nur wenn eindeutig und nicht schon einem anderen Mitarbeiter zugeordnet.
 */
export function vorschlagGerdaPerson(name: string | null | undefined, personen: readonly string[], belegt: ReadonlySet<string> = new Set()): string | null {
  const vorname = norm(teileName(name).vorname.split(" ")[0] ?? "");
  if (!vorname) return null;
  const frei = personen.filter((p) => !belegt.has(p));
  const gleich = frei.filter((p) => norm(p) === vorname);
  if (gleich.length === 1) return gleich[0];
  if (gleich.length > 1) return null;
  const anfang = frei.filter((p) => norm(p).length >= 3 && vorname.startsWith(norm(p)));
  return anfang.length === 1 ? anfang[0] : null;
}
