import { createClient } from "@/lib/supabase/server";
import { abnahmeNutzer, jsonFehler } from "@/lib/abnahme/server-auth";
import { haeufigePruefpunkte } from "@/lib/data/abnahme-pruefpunkte";

export const dynamic = "force-dynamic";

/** Prüfpunkt-Vorschläge: häufigste Texte über alle Protokolle (Top 60). Das Tablet speichert sie für offline. */
export async function GET() {
  const ctx = await abnahmeNutzer();
  if (!ctx) return jsonFehler(401, "Nicht angemeldet oder kein Zugriff.");
  try {
    const liste = await haeufigePruefpunkte(await createClient());
    return Response.json({ ok: true, liste }, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (e) {
    return jsonFehler(500, e instanceof Error ? e.message : "Fehler");
  }
}
