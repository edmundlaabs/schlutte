import { createClient } from "@/lib/supabase/server";
import { getActiveEmployees } from "@/lib/data/employees";
import { PlanFehler, planDbFehler } from "@/lib/wochenplanung/fehler";
import type { TagZeile } from "@/lib/wochenplanung/arbeitszeit";
import {
  istPlanungsrolle,
  TESTKONTO,
  type Arbeitsgang,
  type Arbeitszeit,
  type Kostenstelle,
  type PlanPerson,
  type Planungsrolle,
  type Qualifikation,
  type QualifikationStufe,
  type Ressource,
} from "@/lib/wochenplanung/typen";

/**
 * Datenzugriff Wochenplanung. Läuft immer mit der Sitzung des Nutzers: Die Regeln der Datenbank gelten
 * (Migration 20261223_wochenplanung_grundlage.sql), kein Service-Role-Key.
 */

/** Gesperrtes Ändern liefert keinen Fehler, sondern 0 Zeilen. */
function treffer(data: readonly unknown[] | null, kontext: string) {
  if (!data?.length) throw new PlanFehler(`${kontext}: Eintrag nicht gefunden oder keine Freischaltung.`);
}

// ─── Lesen ───────────────────────────────────────────────────────────────────

export async function ladePlanungsrolle(): Promise<Planungsrolle | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("plan_rolle");
  if (error) throw planDbFehler(error, "Planungsrolle konnte nicht geladen werden");
  return istPlanungsrolle(data) ? data : null;
}

/** Alle aktiven Mitarbeiter ohne Testkonto, mit Rolle und Einplanung. */
export async function ladePersonen(): Promise<PlanPerson[]> {
  const supabase = await createClient();
  const [mitarbeiter, rollen, personen] = await Promise.all([
    getActiveEmployees(),
    supabase.from("plan_rollen").select("employee_id, rolle"),
    supabase.from("plan_personen").select("employee_id, eingeplant, produktion_nur_notfall"),
  ]);
  if (rollen.error) throw planDbFehler(rollen.error, "Rollen konnten nicht geladen werden");
  if (personen.error) throw planDbFehler(personen.error, "Personen konnten nicht geladen werden");
  const rolle = new Map(rollen.data.map((r) => [r.employee_id as string, r.rolle as Planungsrolle]));
  const person = new Map(personen.data.map((p) => [p.employee_id as string, p]));
  return mitarbeiter
    .filter((e) => e.id && (e.initials ?? "").toUpperCase() !== TESTKONTO)
    .map((e) => ({
      id: e.id!,
      name: e.name,
      rolle: rolle.get(e.id!) ?? null,
      eingeplant: person.get(e.id!)?.eingeplant === true,
      nurNotfall: person.get(e.id!)?.produktion_nur_notfall === true,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
}

export async function ladeArbeitszeiten(): Promise<Arbeitszeit[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plan_arbeitszeiten")
    .select("employee_id, gueltig_ab, wochentag, von, bis, pause_ab, pause_min, netto_min")
    .order("gueltig_ab")
    .order("wochentag");
  if (error) throw planDbFehler(error, "Arbeitszeiten konnten nicht geladen werden");
  return data.map((r) => ({
    employeeId: r.employee_id,
    gueltigAb: r.gueltig_ab,
    wochentag: r.wochentag,
    von: String(r.von).slice(0, 5),
    bis: String(r.bis).slice(0, 5),
    pauseAb: r.pause_ab ? String(r.pause_ab).slice(0, 5) : null,
    pauseMin: r.pause_min,
    nettoMin: r.netto_min,
  }));
}

export async function ladeKostenstellen(): Promise<Kostenstelle[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("plan_kostenstellen").select("id, nummer, bezeichnung, aktiv").order("nummer");
  if (error) throw planDbFehler(error, "Kostenstellen konnten nicht geladen werden");
  return data;
}

export async function ladeArbeitsgaenge(): Promise<Arbeitsgang[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plan_arbeitsgaenge")
    .select("id, name, kostenstelle_id, zuordnung_bestaetigt, qualifikation_id, qualifikation_komplex_id, aktiv")
    .order("sortierung")
    .order("name");
  if (error) throw planDbFehler(error, "Arbeitsgänge konnten nicht geladen werden");
  return data.map((r) => ({
    id: r.id,
    name: r.name,
    kostenstelleId: r.kostenstelle_id,
    zuordnungBestaetigt: r.zuordnung_bestaetigt,
    qualifikationId: r.qualifikation_id,
    qualifikationKomplexId: r.qualifikation_komplex_id,
    aktiv: r.aktiv,
  }));
}

export async function ladeRessourcen(): Promise<Ressource[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("plan_ressourcen").select("id, name, art, werk, aktiv").order("art", { ascending: false }).order("name");
  if (error) throw planDbFehler(error, "Maschinen konnten nicht geladen werden");
  return data as Ressource[];
}

export async function ladeQualifikationen(): Promise<{ liste: Qualifikation[]; stufen: QualifikationStufe[] }> {
  const supabase = await createClient();
  const [q, s] = await Promise.all([
    supabase.from("plan_qualifikationen").select("id, name, aktiv").order("sortierung").order("name"),
    supabase.from("plan_qualifikation_stufen").select("employee_id, qualifikation_id, stufe"),
  ]);
  if (q.error) throw planDbFehler(q.error, "Qualifikationen konnten nicht geladen werden");
  if (s.error) throw planDbFehler(s.error, "Qualifikationen konnten nicht geladen werden");
  return {
    liste: q.data,
    stufen: s.data.map((r) => ({ employeeId: r.employee_id, qualifikationId: r.qualifikation_id, stufe: r.stufe })),
  };
}

// ─── Schreiben ───────────────────────────────────────────────────────────────

/** rolle null = Rolle entziehen. */
export async function speichereRolle(employeeId: string, rolle: Planungsrolle | null): Promise<void> {
  const supabase = await createClient();
  const { error } = rolle
    ? await supabase.from("plan_rollen").upsert({ employee_id: employeeId, rolle })
    : await supabase.from("plan_rollen").delete().eq("employee_id", employeeId);
  if (error) throw planDbFehler(error, "Rolle konnte nicht gespeichert werden");
}

export async function speicherePerson(employeeId: string, eingeplant: boolean, nurNotfall: boolean): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("plan_personen")
    .upsert({ employee_id: employeeId, eingeplant, produktion_nur_notfall: nurNotfall });
  if (error) throw planDbFehler(error, "Person konnte nicht gespeichert werden");
}

/** Ersetzt den ganzen Satz zu diesem Datum in einem Zug. */
export async function speichereArbeitszeit(employeeId: string | null, gueltigAb: string, tage: TagZeile[]): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("plan_arbeitszeit_speichern", { p_employee_id: employeeId, p_gueltig_ab: gueltigAb, p_tage: tage });
  if (error) throw planDbFehler(error, "Arbeitszeit konnte nicht gespeichert werden");
}

export async function loescheArbeitszeit(employeeId: string | null, gueltigAb: string): Promise<void> {
  const supabase = await createClient();
  const q = supabase.from("plan_arbeitszeiten").delete().eq("gueltig_ab", gueltigAb);
  const { data, error } = await (employeeId ? q.eq("employee_id", employeeId) : q.is("employee_id", null)).select("id");
  if (error) throw planDbFehler(error, "Arbeitszeit konnte nicht gelöscht werden");
  treffer(data, "Arbeitszeit konnte nicht gelöscht werden");
}

type Katalog = "plan_kostenstellen" | "plan_arbeitsgaenge" | "plan_ressourcen" | "plan_qualifikationen";

/** Katalogeintrag anlegen (id null) oder ändern. Gelöscht wird nie, nur deaktiviert. */
export async function speichereEintrag(tabelle: Katalog, id: string | null, werte: Record<string, unknown>): Promise<void> {
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from(tabelle).update(werte).eq("id", id).select("id")
    : await supabase.from(tabelle).insert(werte).select("id");
  if (error) throw planDbFehler(error, "Eintrag konnte nicht gespeichert werden");
  treffer(data, "Eintrag konnte nicht gespeichert werden");
}

export async function speichereStufe(employeeId: string, qualifikationId: string, stufe: number): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("plan_qualifikation_stufen")
    .upsert({ employee_id: employeeId, qualifikation_id: qualifikationId, stufe });
  if (error) throw planDbFehler(error, "Stufe konnte nicht gespeichert werden");
}
