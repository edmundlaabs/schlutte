import { createClient } from "@/lib/supabase/server";
import { istOriginalFoto, type ArchivDok, type ArchivObjekt } from "@/lib/abnahme/archiv";

type Client = Awaited<ReturnType<typeof createClient>>;

export type ArchivQuelle = { ordnerNr: string | null; kunde: string; dokumente: ArchivDok[]; objekte: ArchivObjekt[] };

/** Dokumente (Abnahmen + Regieberichte) einer Kommission bzw. ein einzelnes Protokoll ohne Kommission, samt Storage-Objekten. Rein lesend. */
export async function ladeArchivQuelle(supabase: Client, ref: { nr?: string | null; id?: string | null }): Promise<ArchivQuelle | null> {
  const nr = ref.nr?.trim() || null;
  const pq = supabase.from("abnahme_protokolle").select("id,kommission_nr,kunde,status,abgeschlossen_at,created_at");
  const [p, r] = await Promise.all([
    nr ? pq.eq("kommission_nr", nr) : pq.eq("id", ref.id ?? ""),
    nr ? supabase.from("abnahme_regieberichte").select("id,kunde,status,datum,created_at").eq("kommission_nr", nr) : Promise.resolve({ data: [] as Record<string, string>[] }),
  ]);
  const dokumente: ArchivDok[] = [
    ...(p.data ?? []).map((d) => ({ id: d.id as string, typ: "abnahme" as const, datum: String(d.abgeschlossen_at ?? d.created_at), status: d.status as string })),
    ...((r.data ?? []) as Record<string, string>[]).map((d) => ({ id: d.id, typ: "regie" as const, datum: String(d.datum ?? d.created_at), status: d.status })),
  ];
  if (dokumente.length === 0) return null;
  const g = await supabase.rpc("abnahme_dateigroessen", { p_ids: dokumente.map((d) => d.id) });
  if (g.error) throw new Error(`Dateiliste: ${g.error.message}`);
  const objekte = ((g.data ?? []) as { dok_id: string; name: string; size: number | string }[]).map((o) => ({ dok_id: o.dok_id, name: o.name, size: Number(o.size) }));
  return { ordnerNr: nr, kunde: (p.data?.[0]?.kunde as string | undefined) ?? "", dokumente, objekte };
}

export const originaleVon = (q: ArchivQuelle): ArchivObjekt[] => q.objekte.filter((o) => istOriginalFoto(o.name));
