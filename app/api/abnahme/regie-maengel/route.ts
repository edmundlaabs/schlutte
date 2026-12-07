import { abnahmeNutzer, jsonFehler } from "@/lib/abnahme/server-auth";
import { ladeMaengelFuerRegie } from "@/lib/data/abnahme-behebung";

export const dynamic = "force-dynamic";

/** Regiebericht „Aus Mängelliste übernehmen“ (1.18.0): alle Mängellisten-Punkte der Kommission, nach Protokoll und Raum. */
export async function GET(request: Request) {
  const ctx = await abnahmeNutzer();
  if (!ctx) return jsonFehler(401, "Nicht angemeldet oder kein Zugriff.");
  const nr = (new URL(request.url).searchParams.get("nr") ?? "").trim();
  if (!nr) return jsonFehler(400, "Kommissionsnummer fehlt.");
  try {
    return Response.json({ ok: true, gruppen: await ladeMaengelFuerRegie(nr) });
  } catch (e) {
    console.error("Regie-Mängel:", e);
    return jsonFehler(500, e instanceof Error ? e.message : "Mängelliste konnte nicht geladen werden.");
  }
}
