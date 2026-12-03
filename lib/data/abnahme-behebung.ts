import { createClient } from "@/lib/supabase/server";
import {
  baueBehebungsPunkte, mangelIdFuer, nachherFotosVon, punktZuRow, rowZuBehebungFoto, rowZuPunkt,
  type AnsichtFoto, type BehebungFoto, type BehebungPunkt, type BehebungZeile,
} from "@/lib/abnahme/behebung";
import { pfadOriginal, pfadVorschau } from "@/lib/abnahme/foto-pfade";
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

/**
 * Mängelliste für die Ansicht: Punkte samt Vorher-Fotos (Mangel-Fotos der Abnahme) und Nachher-Fotos, mit kurzlebigen
 * Signed URLs (1 h). Fehlt die Tabelle der Nachher-Fotos noch (Migration nicht ausgeführt), bleibt die Liste nutzbar.
 */
export async function ladeBehebungAnsicht(doc: ProtokollDoc, mitarbeiter: { id: string; name: string }[]): Promise<{ zeilen: BehebungZeile[]; nachherFehlt: boolean }> {
  const punkte = await ladeBehebung(doc);
  const supabase = await createClient();
  const fr = await supabase.from("abnahme_behebung_fotos").select("*").eq("protokoll_id", doc.id);
  const nachherFehlt = Boolean(fr.error);
  const fotos: BehebungFoto[] = fr.error ? [] : (fr.data ?? []).map(rowZuBehebungFoto);
  const vorherVon = (p: BehebungPunkt) => {
    const mid = mangelIdFuer(doc, p);
    return mid ? doc.fotos.filter((f) => f.mangelId === mid) : [];
  };
  const pfade = new Set<string>();
  for (const p of punkte) {
    for (const f of vorherVon(p)) [pfadVorschau(f), pfadOriginal(f)].forEach((x) => x && pfade.add(x));
    for (const f of nachherFotosVon(fotos, p.id)) [pfadVorschau(f), pfadOriginal(f)].forEach((x) => x && pfade.add(x));
  }
  const signed = new Map<string, string>();
  if (pfade.size) {
    const r = await supabase.storage.from("abnahme").createSignedUrls([...pfade], 3600);
    for (const x of r.data ?? []) if (x.path && x.signedUrl) signed.set(x.path, x.signedUrl);
  }
  const url = (p: string | null) => (p ? signed.get(p) ?? null : null);
  const ansicht = (f: { id: string; path: string | null; pathThumb?: string | null; pathOriginal?: string | null; breite: number; hoehe: number }): AnsichtFoto => ({
    id: f.id, vorschau: url(pfadVorschau(f)), original: url(pfadOriginal(f)), breite: f.breite, hoehe: f.hoehe,
  });
  const name = new Map(mitarbeiter.map((m) => [m.id, m.name]));
  return {
    nachherFehlt,
    zeilen: punkte.map((p) => ({
      ...p,
      vorher: vorherVon(p).map(ansicht),
      nachher: nachherFotosVon(fotos, p.id).map(ansicht),
      behobenVonName: p.behobenVon ? name.get(p.behobenVon) ?? "" : "",
    })),
  };
}
