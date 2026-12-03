import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAppAccess } from "@/lib/auth/app-access";
import { ladeProtokollDoc } from "@/lib/data/abnahme";
import { ladeNachtragsDaten } from "@/lib/data/abnahme-nachtraege";
import { getActiveEmployees } from "@/lib/data/employees";
import { kommissionAnzeige } from "@/lib/abnahme/kommission";
import { kundenwuenscheVon, ntLabel } from "@/lib/abnahme/kundenwunsch";
import { NachtragListe } from "@/components/abnahme/NachtragListe";

export const metadata = { title: "Nachtragsliste" };

export default async function NachtraegeSeite({ params }: { params: Promise<{ id: string }> }) {
  await requireAppAccess("abnahme");
  const { id } = await params;
  const doc = await ladeProtokollDoc(id);
  if (!doc) notFound();
  const [daten, mitarbeiter] = await Promise.all([ladeNachtragsDaten(doc), getActiveEmployees()]);
  const nachtraege = kundenwuenscheVon(doc).map((w) => ({
    id: w.id,
    // 1.13.0: feste NT-Nummer (gleich wie im Kunden-PDF); Altdaten ohne Nummer → leer, die Liste zählt dann selbst.
    nr: ntLabel(w),
    text: w.text,
    ort: [doc.raeume.find((r) => r.id === w.raumId)?.name, w.position].filter(Boolean).join(" · "),
    fotoUrl: w.foto?.path ? (daten.fotoUrls[w.foto.path] ?? null) : null,
  }));

  return (
    <>
      <header className="aus-head">
        <Link className="aus-back" href={`/abnahme/protokoll/${id}`}>← Protokoll</Link>
        <span className="aus-eyebrow">Nachtragsliste (intern)</span>
        <h1 className="aus-h1">{kommissionAnzeige(doc.kommissionNr, "de")} · {doc.kunde}</h1>
        {doc.titel && <p className="aus-lede">{doc.titel}</p>}
      </header>
      <NachtragListe
        protokollId={id}
        kopf={{ kommissionNr: doc.kommissionNr, kunde: doc.kunde, titel: doc.titel }}
        nachtraege={nachtraege}
        zeiten={daten.zeiten}
        erledigt={daten.erledigt}
        mitarbeiter={mitarbeiter.filter((m) => m.id).map((m) => ({ id: m.id as string, name: m.name }))}
        listeErzeugt={daten.liste?.erzeugtAt ?? null}
        folgeAbnahmen={daten.folgeAbnahmen}
      />
    </>
  );
}
