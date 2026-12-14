import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ladeProjekt, ladeVersionen } from "@/lib/data/visu";
import { ladeEinstellungen } from "@/lib/data/visu-einstellungen";
import { ladeAllePresets } from "@/lib/data/visu-presets";
import { hfVariablenNamen, hfZugang, hfZugangForm } from "@/lib/data/visu-rechnen";
import { requireAppAccess } from "@/lib/auth/app-access";
import { projektModelle } from "@/lib/visu/auftrag";
import { aktiveModelle } from "@/lib/visu/einstellungen";
import { aktuelleFassungen } from "@/lib/visu/presets";
import { formatDate } from "@/lib/utils";
import { ProjektAnsichten } from "./ProjektAnsichten";
import { ProjektKopf } from "./ProjektKopf";
import { RechenLeiste } from "./RechenLeiste";

export const metadata: Metadata = { title: "Projekt" };
/** Server Actions dieser Seite (Rechnen, Abgleich mit Herunterladen der Ergebnisse) brauchen mehr als die Standardzeit. */
export const maxDuration = 60;

const STATUS: Record<string, string> = { entwurf: "Entwurf", in_arbeit: "In Arbeit", fertig: "Fertig", archiviert: "Archiviert" };

export default async function VisuProjektPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const daten = await ladeProjekt(id);
  if (!daten) notFound();
  const { projekt, ansichten, erstellerName } = daten;
  const gesperrt = projekt.status === "archiviert";
  const [versionen, { einstellungen }, { presets }] = await Promise.all([
    ladeVersionen(ansichten.map((a) => a.id)), ladeEinstellungen(), ladeAllePresets(),
  ]);
  const aktiv = aktuelleFassungen(presets).filter((p) => p.aktiv);
  const optionen = (kat: string) => aktiv.filter((p) => p.kategorie === kat).map((p) => ({ id: p.id, name: p.name, beschreibung: p.beschreibung }));
  const gewaehlt = projektModelle(einstellungen, projekt.modelle).map((m) => m.key);
  const offen = versionen.filter((v) => v.status === "wartend" || v.status === "laeuft").length;
  const wartend = versionen.filter((v) => v.status === "wartend").length;
  const zugangFehlt = !hfZugang();
  const ctx = await requireAppAccess("visu");
  const abgelehnt = versionen.some((v) => v.status === "fehler" && /Higgsfield 401/.test(v.fehler ?? ""));
  const diagnose = ctx.isFinance && (zugangFehlt || abgelehnt)
    ? `Umgebung: ${process.env.VERCEL_ENV ?? "lokal"}. Gefundene Variablen: ${hfVariablenNamen().join(", ") || "keine mit HF/HIGGS"}. ${hfZugangForm()}.`
    : null;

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
        <RechenLeiste
          projektId={projekt.id}
          gesperrt={gesperrt}
          presets={{
            boden_id: (projekt.presets?.boden_id as string) ?? null,
            wand_id: (projekt.presets?.wand_id as string) ?? null,
            licht_id: (projekt.presets?.licht_id as string) ?? null,
          }}
          optionen={{ boden: optionen("boden"), wand: optionen("wand"), licht: optionen("licht") }}
          modelle={aktiveModelle(einstellungen).map((m) => ({ key: m.key, label: m.label, preis_usd: m.preis_usd, aufloesung: m.aufloesung }))}
          gewaehlt={gewaehlt}
          anzahlAnsichten={ansichten.length}
          offen={offen}
          wartend={wartend}
          bestaetigenAb={einstellungen.kosten_bestaetigung_ab_usd}
          zugangFehlt={zugangFehlt}
          diagnose={diagnose}
          zugangAbgelehnt={abgelehnt}
        />
        <ProjektAnsichten
          projektId={projekt.id}
          gesperrt={gesperrt}
          rechnenMoeglich={!zugangFehlt}
          bilderJeAnsicht={gewaehlt.length}
          ansichten={ansichten.map((a) => ({
            id: a.id, name: a.name, breite: a.breite, hoehe: a.hoehe, quelle: a.quelle_dateiname,
            vorschauUrl: a.vorschauUrl, originalUrl: a.originalUrl, freigegeben: Boolean(a.freigegebene_version_id),
            hinweis: a.hinweis_en, versionen: versionen.filter((v) => v.ansicht_id === a.id),
          }))}
        />
      </div>
    </>
  );
}
