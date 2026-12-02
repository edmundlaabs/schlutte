import { createClient } from "@/lib/supabase/server";
import { ladeProtokollDoc } from "@/lib/data/abnahme";
import type { NachtragZeit } from "@/lib/abnahme/nachtraege";

export type NachtragsDaten = {
  zeiten: NachtragZeit[];
  erledigt: Record<string, boolean>;
  fotoUrls: Record<string, string>;
  liste: { erzeugtAt: string } | null;
  folgeAbnahmen: { id: string; status: string }[];
};

/** Stunden, Erledigt-Stand, signierte Foto-URLs und Folge-Abnahmen zur Nachtragsliste eines Protokolls. */
export async function ladeNachtragsDaten(doc: NonNullable<Awaited<ReturnType<typeof ladeProtokollDoc>>>): Promise<NachtragsDaten> {
  const supabase = await createClient();
  const pfade = (doc.kundenwuensche ?? []).map((w) => w.foto?.path).filter((p): p is string => Boolean(p));
  const [z, st, li, fo, urls] = await Promise.all([
    supabase.from("abnahme_nachtrag_zeiten").select("*").eq("protokoll_id", doc.id).order("created_at"),
    supabase.from("abnahme_nachtrag_status").select("wunsch_id,erledigt_at").eq("protokoll_id", doc.id),
    supabase.from("abnahme_nachtragslisten").select("erzeugt_at").eq("protokoll_id", doc.id).maybeSingle(),
    supabase.from("abnahme_protokolle").select("id,status").eq("folge_von", doc.id).order("created_at", { ascending: false }),
    pfade.length ? supabase.storage.from("abnahme").createSignedUrls(pfade, 3600) : Promise.resolve({ data: [] as { path: string | null; signedUrl: string }[] }),
  ]);
  if (z.error) throw new Error(`Nachtragsliste: ${z.error.message}`);
  const fotoUrls: Record<string, string> = {};
  for (const e of urls.data ?? []) if (e.path && e.signedUrl) fotoUrls[e.path] = e.signedUrl;
  return {
    zeiten: (z.data ?? []).map((r) => ({
      id: r.id as string, wunschId: r.wunsch_id as string, employeeId: (r.employee_id as string | null) ?? null, employeeName: r.employee_name as string,
      stunden: Number(r.stunden), datum: (r.datum as string | null) ?? null, notiz: (r.notiz as string | null) ?? "",
    })),
    erledigt: Object.fromEntries((st.data ?? []).map((r) => [r.wunsch_id as string, Boolean(r.erledigt_at)])),
    fotoUrls,
    liste: li.data ? { erzeugtAt: li.data.erzeugt_at as string } : null,
    folgeAbnahmen: (fo.data ?? []).map((f) => ({ id: f.id as string, status: f.status as string })),
  };
}
