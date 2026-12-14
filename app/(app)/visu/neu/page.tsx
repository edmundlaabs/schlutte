import type { Metadata } from "next";
import { NeuesProjekt } from "./NeuesProjekt";

export const metadata: Metadata = { title: "Neues Projekt" };

export default function VisuNeuPage() {
  return (
    <>
      <header className="aus-head">
        <span className="aus-eyebrow">Visu</span>
        <h1 className="aus-h1">Neues Projekt</h1>
        <p className="aus-lede">
          Titel und optional die Kommissionsnummer, dann die Vectorworks-PDFs oder Bilder ablegen. Die Renderings werden im Browser in
          Originalauflösung ausgelesen und direkt gespeichert.
        </p>
      </header>
      <NeuesProjekt />
    </>
  );
}
