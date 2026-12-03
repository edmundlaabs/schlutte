import { zaehlePruefpunkte, type HaeufigerPruefpunkt } from "@/lib/abnahme/pruefpunkt-tags";

type Client = { from: (t: string) => { select: (c: string) => { range: (a: number, b: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> } } };

/** Häufigste Prüfpunkt-Texte über alle Protokolle (Top 60, ohne die festen). Liest seitenweise (max. 20 000 Zeilen). */
export async function haeufigePruefpunkte(supabase: unknown, max = 60): Promise<HaeufigerPruefpunkt[]> {
  const sb = supabase as Client;
  const texte: string[] = [];
  const SEITE = 1000;
  for (let von = 0; von < 20000; von += SEITE) {
    const r = await sb.from("abnahme_pruefpunkte").select("text_de").range(von, von + SEITE - 1);
    if (r.error) throw new Error(r.error.message);
    const zeilen = (r.data ?? []) as { text_de?: unknown }[];
    for (const z of zeilen) if (typeof z.text_de === "string") texte.push(z.text_de);
    if (zeilen.length < SEITE) break;
  }
  return zaehlePruefpunkte(texte, max);
}
