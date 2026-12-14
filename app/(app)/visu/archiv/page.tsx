import type { Metadata } from "next";

export const metadata: Metadata = { title: "Archiv" };

export default function VisuArchivPage() {
  return (
    <>
      <header className="aus-head">
        <span className="aus-eyebrow">Visu</span>
        <h1 className="aus-h1">Archiv</h1>
        <p className="aus-lede">Abgeschlossene Projekte, ZIP-Export der freigegebenen Versionen und Protokoll der Downloads.</p>
      </header>
      <div className="aus-empty">
        <p className="aus-empty-title">Noch nichts archiviert</p>
      </div>
    </>
  );
}
