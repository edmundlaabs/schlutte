import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAppAccess } from "@/lib/auth/app-access";
import { ladeAllePresets } from "@/lib/data/visu-presets";
import { aktuelleFassungen, PRESET_KATEGORIEN, verlauf } from "@/lib/visu/presets";
import { formatDate } from "@/lib/utils";
import { PresetForm } from "./PresetForm";

export const metadata: Metadata = { title: "Presets" };

export default async function VisuPresetsPage() {
  const ctx = await requireAppAccess("visu");
  if (!ctx.isFinance) redirect("/visu");
  const { presets, tabelleFehlt } = await ladeAllePresets();
  const aktuell = aktuelleFassungen(presets);

  return (
    <>
      <header className="aus-head">
        <span className="aus-eyebrow">Visu · CEO/Admin</span>
        <h1 className="aus-h1">Presets</h1>
        <p className="aus-lede">
          Bausteine des Prompts. Name und Beschreibung auf Deutsch, der Prompt-Text auf Englisch. Jede inhaltliche Änderung legt eine neue
          Version an; frühere Versionen bleiben erhalten, damit jedes Ergebnis nachvollziehbar ist.
        </p>
      </header>
      {tabelleFehlt ? (
        <div className="aus-note is-danger" role="alert"><div className="aus-note-body"><p className="aus-note-title">Datenbank noch nicht eingerichtet</p><p>Die Migration 20261214_visu.sql fehlt.</p></div></div>
      ) : (
        <div className="aus-stack">
          {PRESET_KATEGORIEN.map((k, i) => {
            const liste = aktuell.filter((p) => p.kategorie === k.key);
            return (
              <section className="aus-card" key={k.key} aria-labelledby={`kat-${k.key}`}>
                <div className="aus-card-head"><h2 id={`kat-${k.key}`} className="aus-card-title">{k.titel}</h2><span className="aus-index">{String(i + 1).padStart(2, "0")}</span></div>
                <p className="aus-help">{k.hilfe}</p>
                <div>
                  {liste.map((p) => {
                    const fruehere = verlauf(presets, p.id).slice(0, -1).reverse();
                    return (
                      <div className="visu-preset" key={p.id}>
                        <PresetForm preset={p} kategorie={k.key} />
                        {fruehere.length > 0 && (
                          <details className="visu-verlauf">
                            <summary>{fruehere.length} frühere Version{fruehere.length === 1 ? "" : "en"}</summary>
                            <ol>
                              {fruehere.map((v) => (
                                <li key={v.id}>
                                  <span>V{v.version} · {v.name} · {formatDate(v.created_at)}</span>
                                  <pre className="visu-prompt">{v.prompt_en}</pre>
                                </li>
                              ))}
                            </ol>
                          </details>
                        )}
                      </div>
                    );
                  })}
                  {k.key !== "basis" && k.key !== "verschaerfung" && (
                    <div className="visu-preset"><PresetForm preset={null} kategorie={k.key} /></div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
