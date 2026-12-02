import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatDatum } from "@/lib/abnahme/i18n";
import { PdfKnopf } from "./PdfKnopf";

const statusText = (s: string) => (s === "abgeschlossen" ? "abgeschlossen" : s === "in_arbeit" ? "in Arbeit" : s === "entwurf" ? "Entwurf" : "bereit");

type Zeile = { id: string; status: string; version: number; titel: string | null; folge_von: string | null; datum: string };
type Daten = { protokolle: Zeile[]; regie: { id: string; status: string; datum: string }[]; liste: Set<string> };

async function lade(nr: string): Promise<Daten | null> {
  try {
    const supabase = await createClient();
    const [p, r] = await Promise.all([
      supabase.from("abnahme_protokolle").select("id,status,version,titel,folge_von,abgeschlossen_at,created_at").eq("kommission_nr", nr).order("created_at", { ascending: false }),
      supabase.from("abnahme_regieberichte").select("id,status,datum").eq("kommission_nr", nr).order("created_at", { ascending: false }),
    ]);
    const protokolle: Zeile[] = (p.data ?? []).map((x) => ({
      id: x.id as string, status: x.status as string, version: x.version as number, titel: (x.titel as string | null) ?? null,
      folge_von: (x.folge_von as string | null) ?? null, datum: String(x.abgeschlossen_at ?? x.created_at).slice(0, 10),
    }));
    const regie = (r.data ?? []).map((x) => ({ id: x.id as string, status: x.status as string, datum: String(x.datum).slice(0, 10) }));
    if (protokolle.length === 0 && regie.length === 0) return null;
    const nl = protokolle.length ? await supabase.from("abnahme_nachtragslisten").select("protokoll_id").in("protokoll_id", protokolle.map((x) => x.id)) : { data: [] as { protokoll_id: string }[] };
    return { protokolle, regie, liste: new Set((nl.data ?? []).map((x) => x.protokoll_id as string)) };
  } catch (e) {
    console.error("Abnahme-Dokumente der Kommission:", e);
    return null;
  }
}

/**
 * Abnahme-Dokumente einer Kommission (Protokolle, Regieberichte, Nachtragslisten) auf der Kommissionsseite.
 * Ohne Abnahme-Zugriff liefert die Datenbank (RLS) nichts: der Block erscheint dann nicht.
 */
export async function KommissionAbnahme({ nr }: { nr: string }) {
  const d = await lade(nr);
  if (!d) return null;
  const zeile = { display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", minHeight: 44, borderBottom: "1px solid var(--border-strong, #ddd)" } as const;
  return (
    <section>
      <div style={{ marginBottom: 14 }}>
        <span className="grb-eyebrow">Abnahme</span>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 400, color: "var(--fg)", marginTop: 4 }}>Abnahmeprotokolle, Regieberichte, Nachtragslisten</div>
      </div>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
        {d.protokolle.map((x) => (
          <li key={x.id} style={zeile}>
            <Link href={`/abnahme/protokoll/${x.id}`}>{x.folge_von ? "2. Abnahme" : "Abnahmeprotokoll"}{x.version > 1 ? ` · Version ${x.version}` : ""}{x.titel ? ` · ${x.titel}` : ""}</Link>
            <span className="aus-muted">{statusText(x.status)} · {formatDatum(x.datum, "de")}</span>
            {d.liste.has(x.id) && <PdfKnopf href={`/api/abnahme/nachtragsliste?id=${x.id}`}>Nachtragsliste (PDF)</PdfKnopf>}
            {x.status === "abgeschlossen" && <Link href={`/abnahme/protokoll/${x.id}/nachtraege`}>Nachträge</Link>}
          </li>
        ))}
        {d.regie.map((x) => (
          <li key={x.id} style={zeile}>
            <Link href={`/abnahme/regie/ansicht/${x.id}`}>Regiebericht</Link>
            <span className="aus-muted">{x.status === "abgeschlossen" ? "abgeschlossen" : "Entwurf"} · {formatDatum(x.datum, "de")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
