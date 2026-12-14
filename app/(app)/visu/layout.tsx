import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import "@/styles/auslagen.css";
import "@/styles/abnahme.css";
import "@/styles/visu.css";
import { requireAppAccess } from "@/lib/auth/app-access";
import { VisuSideNav } from "@/components/visu/VisuSideNav";
import { GuthabenHinweis } from "@/components/visu/GuthabenHinweis";
import { kostenSeit, ladeEinstellungen } from "@/lib/data/visu-einstellungen";
import { guthabenStand, type GuthabenStand } from "@/lib/visu/einstellungen";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Visu — Schlutte", template: "%s — Visu" },
  description: "Vectorworks-Renderings fotorealistisch aufbereiten.",
};

export default async function VisuLayout({ children }: { children: ReactNode }) {
  const ctx = await requireAppAccess("visu");
  // Guthaben-Hinweis auf allen Visu-Seiten; ein Fehler beim Lesen darf die App nicht blockieren.
  let stand: GuthabenStand | null = null;
  let schwelle = 20;
  try {
    const { einstellungen } = await ladeEinstellungen();
    schwelle = einstellungen.guthaben_warnung_prozent;
    if (einstellungen.guthaben_aufgeladen_usd) {
      stand = guthabenStand(einstellungen, await kostenSeit(einstellungen.guthaben_aufgeladen_am));
    }
  } catch {
    stand = null;
  }
  return (
    <div className="aus abn abn-frame visu">
      <Suspense fallback={null}><VisuSideNav finance={ctx.isFinance} /></Suspense>
      <main className="aus-main abn-main">
        <GuthabenHinweis stand={stand} schwelle={schwelle} admin={ctx.isFinance} />
        {children}
      </main>
    </div>
  );
}
