import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ladeProjekt } from "@/lib/data/visu";
import { formatDate } from "@/lib/utils";
import { ProjektAnsichten } from "./ProjektAnsichten";
import { ProjektKopf } from "./ProjektKopf";

export const metadata: Metadata = { title: "Projekt" };

const STATUS: Record<string, string> = { entwurf: "Entwurf", in_arbeit: "In Arbeit", fertig: "Fertig", archiviert: "Archiviert" };

export default async function VisuProjektPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const daten = await ladeProjekt(id);
  if (!daten) notFound();
  const { projekt, ansichten, erstellerName } = daten;
  const gesperrt = projekt.status === "archiviert";

  return (
    <>
      <header className="aus-head">
        <Link href="/visu" className="aus-back">← Übersicht</Link>
        <span className="aus-eyebrow">
          Visu{projekt.kommission_nr ? ` · Kommission ${projekt.kommission_nr}` : ""}{projekt.kunde ? ` · ${projekt.kunde}` : ""}
        </span>
        <h1 className="aus-h1">{projekt.titel}</h1>
        <p className="aus-lede">
          <span className="aus-chip is-plain">{STATUS[projekt.status] ?? projekt.status}</span>{" "}
          {ansichten.length} Ansicht{ansichten.length === 1 ? "" : "en"} · angelegt {formatDate(projekt.created_at)}{erstellerName ? ` von ${erstellerName}` : ""}
        </p>
      </header>
      <div className="aus-stack">
        <ProjektKopf
          id={projekt.id}
          gesperrt={gesperrt}
          start={{ titel: projekt.titel, kommission_nr: projekt.kommission_nr ?? "", notiz: projekt.notiz ?? "" }}
          kunde={projekt.kunde}
        />
        <ProjektAnsichten
          projektId={projekt.id}
          gesperrt={gesperrt}
          ansichten={ansichten.map((a) => ({
            id: a.id, name: a.name, breite: a.breite, hoehe: a.hoehe, quelle: a.quelle_dateiname,
            vorschauUrl: a.vorschauUrl, originalUrl: a.originalUrl, freigegeben: Boolean(a.freigegebene_version_id),
          }))}
        />
      </div>
    </>
  );
}
