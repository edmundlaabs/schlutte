import { createClient } from "@/lib/supabase/server";
import { baueBehebungsPunkte, punktZuRow, rowZuPunkt, type BehebungPunkt } from "@/lib/abnahme/behebung";
import type { ProtokollDoc } from "@/lib/abnahme/types";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Legt die Behebungsliste eines abgeschlossenen Protokolls an (idempotent: vorhandene Punkte bleiben unverändert). */
export async function erzeugeBehebungsListe(supabase: Client, doc: ProtokollDoc): Promise<{ error?: string }> {
  const punkte = baueBehebungsPunkte(doc);
  if (punkte.length === 0) return {};
  const r = await supabase.from("abnahme_behebung").upsert(punkte.map((p) => punktZuRow(doc.id, p)), { onConflict: "protokoll_id,punkt_key", ignoreDuplicates: true });
  return r.error ? { error: r.error.message } : {};
}

/**
 * Lädt die Behebungsliste. Fehlt sie noch (Protokoll von vor 1.9.0 oder Sync-Fehler), wird sie aus dem abgeschlossenen
 * Protokoll erzeugt. Offene Punkte zuerst, dann nach Reihenfolge.
 */
export async function ladeBehebung(doc: ProtokollDoc): Promise<BehebungPunkt[]> {
  const supabase = await createClient();
  const lies = async () => supabase.from("abnahme_behebung").select("*").eq("protokoll_id", doc.id).order("sort");
  let r = await lies();
  if (r.error) throw new Error(`Behebungsliste: ${r.error.message}`);
  if ((r.data ?? []).length === 0 && doc.status === "abgeschlossen") {
    const e = await erzeugeBehebungsListe(supabase, doc);
    if (e.error) throw new Error(`Behebungsliste: ${e.error}`);
    r = await lies();
    if (r.error) throw new Error(`Behebungsliste: ${r.error.message}`);
  }
  return (r.data ?? []).map(rowZuPunkt);
}

/** Anzahl noch nicht behobener Punkte je Protokoll (für die Ablage). */
export async function offeneBehebungen(protokollIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (protokollIds.length === 0) return out;
  const supabase = await createClient();
  const r = await supabase.from("abnahme_behebung").select("protokoll_id").in("protokoll_id", protokollIds).is("behoben_at", null);
  for (const x of r.data ?? []) out.set(x.protokoll_id as string, (out.get(x.protokoll_id as string) ?? 0) + 1);
  return out;
}
