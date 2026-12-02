/**
 * Gemeinsames für die Testdaten-Skripte der Abnahme (seed-test-abnahmen.ts, delete-test-abnahmen.ts).
 * Läuft mit Node ≥ 22 direkt als TypeScript (Typen werden nur entfernt), Zugang über den Service-Role-Schlüssel.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";

/** Alle Testdaten beginnen mit diesem Kundennamen (Gedankenstrich „–“, nicht Bindestrich). */
export const TEST_PRAEFIX = "TEST – ";
/** Für `like`-Abfragen (Präfix ohne abschließendes Leerzeichen, damit auch „TEST –X“ gefunden würde). */
export const TEST_LIKE = "TEST –%";
export const BUCKET = "abnahme";

export function adminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY fehlen. Aufruf mit: node --env-file=.env.local scripts/…");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const istTestKunde = (kunde: unknown): boolean => typeof kunde === "string" && kunde.startsWith(TEST_PRAEFIX.trim());

/** Wert eines Kommandozeilen-Arguments `--name wert`. */
export function argument(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null;
}

export const hatFlag = (name: string): boolean => process.argv.includes(`--${name}`);

export async function frage(text: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(text)).trim();
  } finally {
    rl.close();
  }
}

/** Alle Dateien unter einem Storage-Präfix (rekursiv; Ordner haben in der Liste keine id). */
export async function listeDateien(supabase: SupabaseClient, praefix: string): Promise<string[]> {
  const out: string[] = [];
  let offset = 0;
  for (;;) {
    const r = await supabase.storage.from(BUCKET).list(praefix, { limit: 1000, offset });
    if (r.error) throw new Error(`Storage-Liste ${praefix}: ${r.error.message}`);
    const eintraege = r.data ?? [];
    for (const e of eintraege) {
      const pfad = `${praefix}/${e.name}`;
      if (e.id === null) out.push(...(await listeDateien(supabase, pfad)));
      else out.push(pfad);
    }
    if (eintraege.length < 1000) break;
    offset += 1000;
  }
  return out;
}
