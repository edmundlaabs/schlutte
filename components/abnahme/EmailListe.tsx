"use client";

import { useState } from "react";
import { fuegeEmailHinzu, parseEmails } from "@/lib/abnahme/emails";

/** Mehrere E-Mail-Adressen als Chips (hinzufügen/entfernen, Format-Prüfung). Gespeichert wird kommagetrennt. */
export function EmailListe({ wert, onWert, disabled, label = "Empfänger" }: { wert: string; onWert: (v: string) => void; disabled?: boolean; label?: string }) {
  const liste = parseEmails(wert);
  const [eingabe, setEingabe] = useState("");
  const [fehler, setFehler] = useState("");

  function hinzu() {
    if (!eingabe.trim()) return;
    const r = fuegeEmailHinzu(liste, eingabe);
    if ("fehler" in r) return setFehler(r.fehler);
    setFehler("");
    setEingabe("");
    onWert(r.liste.join(", "));
  }

  return (
    <div className="aus-field abn-emails">
      <span className="aus-label">{label}</span>
      {liste.length > 0 && (
        <ul className="abn-chips" aria-label={label}>
          {liste.map((a) => (
            <li key={a} className="abn-chip abn-chip-mail">
              {a}
              {!disabled && (
                <button type="button" className="abn-chip-weg" aria-label={`${a} entfernen`} onClick={() => onWert(liste.filter((x) => x !== a).join(", "))}>×</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!disabled && (
        <div className="abn-teilnehmer-add">
          <input
            className="aus-input"
            type="email"
            inputMode="email"
            placeholder="E-Mail-Adresse hinzufügen"
            value={eingabe}
            onChange={(e) => { setEingabe(e.target.value); setFehler(""); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); hinzu(); } }}
            onBlur={() => { if (eingabe.trim()) hinzu(); }}
          />
          <button type="button" className="aus-btn aus-btn-secondary" disabled={!eingabe.trim()} onClick={hinzu}>Hinzufügen</button>
        </div>
      )}
      {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
      {liste.length === 0 && disabled && <span className="aus-muted">keine</span>}
    </div>
  );
}
