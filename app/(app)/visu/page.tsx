import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Übersicht" };

export default function VisuUebersichtPage() {
  return (
    <>
      <header className="aus-head">
        <span className="aus-eyebrow">Visu · Planung und Tools</span>
        <h1 className="aus-h1">Übersicht</h1>
        <p className="aus-lede">
          Vectorworks-Renderings fotorealistisch aufbereiten: Parkett einsetzen, Wände matt, Licht wie im Foto.
          Geometrie, Möbel und Farben bleiben exakt erhalten.
        </p>
        <div className="aus-head-actions">
          <Link href="/visu/neu" className="aus-btn aus-btn-primary">Neues Projekt</Link>
        </div>
      </header>
      <div className="aus-empty">
        <p className="aus-empty-title">Noch keine Projekte</p>
        <p className="aus-help">Projekte, Ansichten und zuletzt bearbeitete Ergebnisse erscheinen hier.</p>
      </div>
    </>
  );
}
