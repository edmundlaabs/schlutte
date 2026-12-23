import type { Commission, CreateCommissionInput } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import { getDocumentCountsByCommission } from "@/lib/data/documents";
import { dbFehler, pruefeTreffer, suchtext } from "@/lib/data/db-ergebnis";

export class CommissionValidationError extends Error {
  field: "no" | "client" | "owner";
  constructor(message: string, field: "no" | "client" | "owner") {
    super(message);
    this.name = "CommissionValidationError";
    this.field = field;
  }
}

const SPALTEN = "id,commission_number,customer_name,project_name,notes,created_by_initials,created_at,updated_at";

type DBCommission = {
  id: string;
  commission_number: string;
  customer_name: string;
  project_name: string | null;
  notes: string | null;
  created_by_initials: string | null;
  created_at: string;
  updated_at: string | null;
};

function toCommission(row: DBCommission): Commission {
  return {
    no: row.commission_number,
    client: row.customer_name,
    project: row.project_name || "",
    status: "in-progress",
    updated: formatDate(row.updated_at || row.created_at),
    owner: row.created_by_initials || "EDL",
    docs: 0,
    note: row.notes || "",
  };
}

async function mitDokumentzahlen(rows: DBCommission[]): Promise<Commission[]> {
  if (rows.length === 0) return [];
  const counts = await getDocumentCountsByCommission();
  return rows.map((row) => {
    const c = counts.get(row.id) ?? { laufzettel: 0, palette: 0, oberflaeche: 0 };
    return {
      ...toCommission(row),
      docs: c.laufzettel + c.palette + c.oberflaeche,
      laufzettelCount: c.laufzettel,
      paletteCount: c.palette,
      oberflaecheCount: c.oberflaeche,
    };
  });
}

/** Alle Kommissionen, neueste Nummer zuerst. Leere Liste = keine vorhanden; Fehler werden geworfen. */
export async function getCommissions(): Promise<Commission[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("commissions")
    .select(SPALTEN)
    .order("commission_number", { ascending: false });
  if (error) throw dbFehler(error, "Kommissionen konnten nicht geladen werden");
  return mitDokumentzahlen((data ?? []) as DBCommission[]);
}

/** null = Nummer gibt es nicht; Fehler werden geworfen. */
export async function getCommissionByNumber(nr: string): Promise<Commission | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("commissions")
    .select(SPALTEN)
    .eq("commission_number", nr)
    .maybeSingle();
  if (error) throw dbFehler(error, "Kommission konnte nicht geladen werden");
  return data ? toCommission(data as DBCommission) : null;
}

export async function searchCommissions(query: string): Promise<Commission[]> {
  if (!query.trim()) return getCommissions();
  const q = suchtext(query);
  if (!q) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("commissions")
    .select(SPALTEN)
    .or(`commission_number.ilike.%${q}%,customer_name.ilike.%${q}%,project_name.ilike.%${q}%`)
    .order("commission_number", { ascending: false });
  if (error) throw dbFehler(error, "Kommissionen konnten nicht gesucht werden");
  return mitDokumentzahlen((data ?? []) as DBCommission[]);
}

export async function createCommission(
  input: CreateCommissionInput
): Promise<Commission> {
  const no = input.no.trim();
  if (!no) {
    throw new CommissionValidationError("Kommissionsnummer ist erforderlich.", "no");
  }
  if (!/^\d{6}$/.test(no)) {
    throw new CommissionValidationError("Kommissionsnummer muss genau 6 Ziffern enthalten.", "no");
  }

  const client = input.client.trim();
  if (!client) {
    throw new CommissionValidationError("Kunde ist erforderlich.", "client");
  }

  const owner = input.owner?.trim() || "EDL";
  if (owner.length > 3) {
    throw new CommissionValidationError("Mitarbeiterkürzel darf maximal 3 Zeichen lang sein.", "owner");
  }

  const supabase = await createClient();

  const { data: vorhanden, error: pruefFehler } = await supabase
    .from("commissions")
    .select("id")
    .eq("commission_number", no)
    .maybeSingle();
  if (pruefFehler) throw dbFehler(pruefFehler, "Kommissionsnummer konnte nicht geprüft werden");
  if (vorhanden) throw new CommissionValidationError("Diese Kommissionsnummer existiert bereits.", "no");

  const { data, error } = await supabase
    .from("commissions")
    .insert({
      commission_number: no,
      customer_name: client,
      project_name: input.project?.trim() || "",
      notes: input.note?.trim() || "",
      created_by_initials: owner.toUpperCase(),
    })
    .select(SPALTEN)
    .single();
  if (error) throw dbFehler(error, "Kommission konnte nicht angelegt werden");

  return { ...toCommission(data as DBCommission), updated: "jetzt" };
}

/**
 * Löscht eine Kommission samt aller zugehörigen Dokumente (Laufzettel & Paletten).
 * Dokumente werden explizit vorab entfernt, damit es unabhängig von der
 * DB-Cascade-Konfiguration keine verwaisten Datensätze gibt.
 * Rückgabe: Anzahl der mitgelöschten Dokumente.
 */
export async function deleteCommission(nr: string): Promise<{ deletedDocuments: number }> {
  const supabase = await createClient();

  const { data: comm, error: commErr } = await supabase
    .from("commissions")
    .select("id")
    .eq("commission_number", nr)
    .maybeSingle();

  if (commErr) throw new Error(`Supabase Fehler: ${commErr.message}`);
  if (!comm) throw new Error(`Kommission ${nr} nicht gefunden.`);

  const { data: docs, error: docErr } = await supabase
    .from("documents")
    .delete()
    .eq("commission_id", comm.id)
    .select("id");
  if (docErr) throw dbFehler(docErr, "Zugehörige Dokumente konnten nicht gelöscht werden");

  const { data: geloescht, error: delErr } = await supabase
    .from("commissions")
    .delete()
    .eq("id", comm.id)
    .select("id");
  if (delErr) throw dbFehler(delErr, "Kommission konnte nicht gelöscht werden");
  pruefeTreffer(geloescht, "Kommission konnte nicht gelöscht werden");

  return { deletedDocuments: docs?.length ?? 0 };
}

export async function updateCommission(
  no: string,
  input: { client: string; project?: string; owner?: string; note?: string }
): Promise<void> {
  const client = input.client.trim();
  if (!client) {
    throw new CommissionValidationError("Kunde ist erforderlich.", "client");
  }

  const owner = input.owner?.trim() || "EDL";
  if (owner.length > 3) {
    throw new CommissionValidationError("Mitarbeiterkürzel darf maximal 3 Zeichen lang sein.", "owner");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("commissions")
    .update({
      customer_name: client,
      project_name: input.project?.trim() || "",
      notes: input.note?.trim() || "",
      created_by_initials: owner.toUpperCase(),
      updated_at: new Date().toISOString(),
    })
    .eq("commission_number", no)
    .select("id");
  if (error) throw dbFehler(error, "Kommission konnte nicht gespeichert werden");
  pruefeTreffer(data, "Kommission konnte nicht gespeichert werden");
}
