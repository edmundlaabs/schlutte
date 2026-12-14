import type { Metadata } from "next";

export const metadata: Metadata = { title: "Neues Projekt" };

export default function VisuNeuPage() {
  return (
    <>
      <header className="aus-head">
        <span className="aus-eyebrow">Visu</span>
        <h1 className="aus-h1">Neues Projekt</h1>
        <p className="aus-lede">Titel, optional Kommissionsnummer, dann Vectorworks-PDFs oder Bilder hochladen.</p>
      </header>
      <div className="aus-note is-warn" role="status">
        <div className="aus-note-body">
          <p className="aus-note-title">Im Aufbau</p>
          <p>Das Anlegen von Projekten und der Upload folgen im nächsten Schritt.</p>
        </div>
      </div>
    </>
  );
}
