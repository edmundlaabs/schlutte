import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAppAccess } from "@/lib/auth/app-access";
import { ladeProtokollDoc } from "@/lib/data/abnahme";
import { ladeBehebung } from "@/lib/data/abnahme-behebung";
import { createClient } from "@/lib/supabase/server";
import { kommissionAnzeige } from "@/lib/abnahme/kommission";
import { BehebungListe } from "@/components/abnahme/BehebungListe";

export const metadata = { title: "Mängelliste" };

export default async function BehebungSeite({ params }: { params: Promise<{ id: string }> }) {
  await requireAppAccess("abnahme");
  const { id } = await params;
  const doc = await ladeProtokollDoc(id);
  if (!doc) notFound();
  const punkte = doc.status === "abgeschlossen" ? await ladeBehebung(doc) : [];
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
          punkte={punkte}
          folgeAbnahmen={(folge.data ?? []).map((f) => ({ id: f.id as string, status: f.status as string }))}
        />
      )}
    </>
  );
}
