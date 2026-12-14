import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAppAccess } from "@/lib/auth/app-access";
import { kostenSeit, ladeEinstellungen } from "@/lib/data/visu-einstellungen";
import { ladeAllePresets } from "@/lib/data/visu-presets";
import { aktuelleFassungen } from "@/lib/visu/presets";
import { guthabenStand } from "@/lib/visu/einstellungen";
import { EinstellungenForm } from "./EinstellungenForm";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function VisuEinstellungenPage() {
  const ctx = await requireAppAccess("visu");
  if (!ctx.isFinance) redirect("/visu");
  const [{ einstellungen, tabelleFehlt }, { presets }] = await Promise.all([ladeEinstellungen(), ladeAllePresets()]);
  const aktuell = aktuelleFassungen(presets).filter((p) => p.aktiv);
  const stand = einstellungen.guthaben_aufgeladen_usd ? guthabenStand(einstellungen, await kostenSeit(einstellungen.guthaben_aufgeladen_am)) : null;

  return (
    <>
      <header className="aus-head">
        <span className="aus-eyebrow">Visu · CEO/Admin</span>
        <h1 className="aus-h1">Einstellungen</h1>
        <p className="aus-lede">Modelle, Kosten, Guthaben-Warnung, automatische Prüfung, Dateinamen und Aufbewahrung.</p>
      </header>
      {tabelleFehlt ? (
        <div className="aus-note is-danger" role="alert">
          <div className="aus-note-body">
            <p className="aus-note-title">Datenbank noch nicht eingerichtet</p>
            <p>Die Migration 20261214_visu.sql fehlt.</p>
          </div>
        </div>
      ) : (
        <EinstellungenForm
          start={einstellungen}
          stand={stand}
          presets={aktuell.map((p) => ({ id: p.id, kategorie: p.kategorie, name: p.name }))}
        />
      )}
    </>
  );
}
