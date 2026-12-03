import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAppAccess } from "@/lib/auth/app-access";
import { ladeProtokollDoc } from "@/lib/data/abnahme";
import { ladeBehebungAnsicht } from "@/lib/data/abnahme-behebung";
import { getActiveEmployees } from "@/lib/data/employees";
import { createClient } from "@/lib/supabase/server";
import { kommissionAnzeige } from "@/lib/abnahme/kommission";
import { BehebungListe } from "@/components/abnahme/BehebungListe";

export const metadata = { title: "Mängelliste" };

export default async function BehebungSeite({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAppAccess("abnahme");
  const { id } = await params;
  const doc = await ladeProtokollDoc(id);
  if (!doc) notFound();
  const mitarbeiter = (await getActiveEmployees().catch(() => [])).filter((e) => e.id && e.is_active !== false).map((e) => ({ id: e.id as string, name: e.name }));
  const ansicht = doc.status === "abgeschlossen" ? await ladeBehebungAnsicht(doc, mitarbeiter) : { zeilen: [], nachherFehlt: false };
  const supabase = await createClient();
  const folge = await supabase.from("abnahme_protokolle").select("id,status,created_at").eq("folge_von", id).order("created_at", { ascending: false });

  return (
    <>
      <header className="aus-head">
        <Link className="aus-back" href={`/abnahme/protokoll/${id}`}>← Protokoll</Link>
        <span className="aus-eyebrow">Mängelliste nach Abschluss</span>
        <h1 className="aus-h1">{kommissionAnzeige(doc.kommissionNr, "de")} · {doc.kunde}</h1>
        {doc.titel && <p className="aus-lede">{doc.titel}</p>}
      </header>
      {doc.status !== "abgeschlossen" ? (
        <div className="aus-card"><p className="aus-muted">Die Mängelliste entsteht automatisch, sobald das Protokoll abgeschlossen ist.</p></div>
      ) : (
        <BehebungListe
          protokollId={id}
          kopf={`${kommissionAnzeige(doc.kommissionNr, "de")} · ${doc.kunde}${doc.titel ? ` · ${doc.titel}` : ""}`}
          zeilen={ansicht.zeilen}
          mitarbeiter={mitarbeiter}
          meId={ctx.employee?.id ?? null}
          nachherFehlt={ansicht.nachherFehlt}
          folgeAbnahmen={(folge.data ?? []).map((f) => ({ id: f.id as string, status: f.status as string }))}
        />
      )}
    </>
  );
}
