"use client";

import { useState } from "react";
import type { Position } from "@/lib/abnahme/types";

export type NeuePosition = { titel: string; menge: string; einheit: string; langtext: string; vorlageId: string | null; pruefpunkte: { de: string; en?: string }[] };

export type PositionDaten = { nr: string; titel: string; menge: string; einheit: string; langtext: string };

/** Position anlegen (Titel, Menge, Prüfpunkte frei oder per Tipp auf Vorschläge) oder – mit `bestehend` – nur ihre Stammdaten ändern. */
export function PositionDialog({ raumName, bestehend, vorschlaege = [], onSave, onSaveDaten, onCancel }: {
  /** Häufige Prüfpunkte als antippbare Tags. */
  vorschlaege?: string[];
  raumName: string;
  bestehend?: Position;
  onSave?: (p: NeuePosition) => void;
  onSaveDaten?: (p: PositionDaten) => void;
  onCancel: () => void;
}) {
  const [nr, setNr] = useState(bestehend?.nr ?? "");
  const [titel, setTitel] = useState(bestehend?.titel ?? "");
  const [menge, setMenge] = useState(bestehend ? bestehend.menge : "1");
  const [einheit, setEinheit] = useState(bestehend ? bestehend.einheit : "Stk");
  const [langtext, setLangtext] = useState(bestehend?.langtext ?? "");
  const [frei, setFrei] = useState("");

  function speichern() {
    if (bestehend) {
      onSaveDaten?.({ nr: nr.trim(), titel: titel.trim(), menge: menge.trim(), einheit: einheit.trim(), langtext: langtext.trim() });
      return;
    }
    const punkte = [
      ...frei.split("\n").map((z) => z.trim()).filter(Boolean).map((z) => ({ de: z, en: z })),
    ];
    onSave?.({ titel: titel.trim(), menge: menge.trim(), einheit: einheit.trim(), langtext: langtext.trim(), vorlageId: null, pruefpunkte: punkte });
  }

  return (
    <div className="abn-modal" role="dialog" aria-modal="true" aria-label={bestehend ? "Position bearbeiten" : "Position hinzufügen"}>
      <div className="abn-modal-card">
        <h2 className="aus-h2">{bestehend ? "Position bearbeiten" : "Position hinzufügen"} · {raumName}</h2>
        {bestehend && (
          <label className="aus-field"><span className="aus-label">Nr.</span>
            <input className="aus-input" value={nr} onChange={(e) => setNr(e.target.value)} /></label>
        )}
        <label className="aus-field"><span className="aus-label">Titel *</span>
          <input className="aus-input" value={titel} onChange={(e) => setTitel(e.target.value)} autoFocus /></label>
        <div className="abn-maße">
          <label className="aus-field"><span className="aus-label">Menge</span>
            <input className="aus-input" value={menge} onChange={(e) => setMenge(e.target.value)} /></label>
          <label className="aus-field"><span className="aus-label">Einheit</span>
            <input className="aus-input" value={einheit} onChange={(e) => setEinheit(e.target.value)} /></label>
        </div>
        <label className="aus-field"><span className="aus-label">Beschreibung (optional)</span>
          <textarea className="aus-textarea" rows={2} value={langtext} onChange={(e) => setLangtext(e.target.value)} /></label>
        {!bestehend && (<>
        {vorschlaege.length > 0 && (
          <div className="aus-field">
            <span className="aus-label">Prüfpunkte antippen</span>
            <div className="abn-tags">
              {vorschlaege.filter((t) => !frei.split("\n").some((z) => z.trim().toLocaleLowerCase("de") === t.toLocaleLowerCase("de"))).map((t) => (
                <button key={t} type="button" className="abn-tag" onClick={() => setFrei((f) => (f.trim() ? `${f.replace(/\s+$/, "")}\n${t}` : t))}>+ {t}</button>
              ))}
            </div>
          </div>
        )}
        <label className="aus-field"><span className="aus-label">Prüfpunkte (eine Zeile je Punkt)</span>
          <textarea className="aus-textarea" rows={3} value={frei} onChange={(e) => setFrei(e.target.value)} /></label>
        </>)}
        <div className="aus-actions abn-modal-actions">
          <button type="button" className="aus-btn aus-btn-secondary" onClick={onCancel}>Abbrechen</button>
          <button type="button" className="aus-btn aus-btn-primary" disabled={!titel.trim()} onClick={speichern}>{bestehend ? "Speichern" : "Position anlegen"}</button>
        </div>
      </div>
    </div>
  );
}
