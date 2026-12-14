"use client";

import { useRef, useState, type DragEvent } from "react";
import type { Eintrag } from "./useAnsichtenUpload";

const STATUS: Record<Eintrag["status"], string> = {
  aufbereiten: "wird aufbereitet …",
  bereit: "bereit",
  hochladen: "wird hochgeladen …",
  fertig: "gespeichert",
  fehler: "Fehler",
};

/** Ablagefläche (Drag-and-drop oder Auswahl) und Liste der aufbereiteten Ansichten mit Name und Vorschau. */
export function DateiAuswahl({
  eintraege, gesperrt, onDateien, onEntfernen, onUmbenennen,
}: {
  eintraege: Eintrag[];
  gesperrt: boolean;
  onDateien: (dateien: File[]) => void;
  onEntfernen: (schluessel: string) => void;
  onUmbenennen: (schluessel: string, name: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [ueber, setUeber] = useState(false);

  function ablegen(ev: DragEvent<HTMLDivElement>) {
    ev.preventDefault();
    setUeber(false);
    if (gesperrt) return;
    const dateien = Array.from(ev.dataTransfer.files ?? []);
    if (dateien.length) onDateien(dateien);
  }

  return (
    <div className="aus-stack">
      <div
        className={`visu-drop${ueber ? " is-ueber" : ""}${gesperrt ? " is-gesperrt" : ""}`}
        onDragOver={(ev) => { ev.preventDefault(); if (!gesperrt) setUeber(true); }}
        onDragLeave={() => setUeber(false)}
        onDrop={ablegen}
      >
        <p className="visu-drop-titel">Vectorworks-PDFs oder Bilder hierher ziehen</p>
        <p className="aus-help">PDF (eingebettetes Rendering in Originalauflösung), PNG oder JPG. Mehrere Dateien auf einmal möglich; „Visu_1.pdf“ wird zu „Visu 1“.</p>
        <button type="button" className="aus-btn aus-btn-secondary aus-btn-sm" onClick={() => input.current?.click()} disabled={gesperrt}>Dateien auswählen</button>
        <input
          ref={input} type="file" hidden multiple accept="application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg"
          onChange={(ev) => { const d = Array.from(ev.target.files ?? []); ev.target.value = ""; if (d.length) onDateien(d); }}
        />
      </div>

      {eintraege.length > 0 && (
        <ul className="visu-auswahl" aria-label="Ausgewählte Ansichten">
          {eintraege.map((e) => (
            <li key={e.schluessel} className={`visu-auswahl-zeile is-${e.status}`}>
              <div className="visu-auswahl-bild">
                {e.vorschauUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.vorschauUrl} alt="" />
                ) : <span aria-hidden>…</span>}
              </div>
              <div className="visu-auswahl-text">
                {e.ansicht && (e.status === "bereit" || e.status === "fehler") ? (
                  <input className="aus-input" aria-label="Name der Ansicht" value={e.name} onChange={(ev) => onUmbenennen(e.schluessel, ev.target.value)} disabled={gesperrt} />
                ) : (
                  <span className="aus-item-title">{e.name}</span>
                )}
                <span className="aus-item-meta">
                  {e.ansicht ? `${e.ansicht.breite} × ${e.ansicht.hoehe} px · ${e.ansicht.quelleDateiname}${e.ansicht.methode === "gerendert" ? " · ohne eingebettetes Bild, mit 300 dpi gerendert" : ""}` : ""}
                </span>
                {e.fehler && <span className="aus-field-error" role="alert">{e.fehler}</span>}
              </div>
              <span className={`aus-chip ${e.status === "fertig" ? "is-done" : e.status === "fehler" ? "is-danger" : "is-plain"}`}>{STATUS[e.status]}</span>
              {e.status !== "hochladen" && e.status !== "fertig" && (
                <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => onEntfernen(e.schluessel)} disabled={gesperrt} aria-label={`${e.name} entfernen`}>×</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
