"use client";

import { useState } from "react";
import { kommissionNachschlagenAction } from "@/app/(app)/visu/actions";

export type ProjektWerte = { titel: string; kommission_nr: string; notiz: string };

/** Titel, Kommissionsnummer (Kunde wird nachgeschlagen und angezeigt), Notiz. */
export function ProjektFelder({
  werte, onChange, fieldErrors, startKunde = null, idPrefix = "vp",
}: {
  werte: ProjektWerte;
  onChange: (w: ProjektWerte) => void;
  fieldErrors?: Record<string, string>;
  startKunde?: string | null;
  idPrefix?: string;
}) {
  const [kunde, setKunde] = useState<{ text: string; fehler: boolean } | null>(startKunde ? { text: startKunde, fehler: false } : null);

  async function nachschlagen(nr: string) {
    const t = nr.replace(/\s+/g, "");
    if (!t) return setKunde(null);
    if (!/^\d{6}$/.test(t)) return setKunde({ text: "Die Kommissionsnummer hat 6 Ziffern.", fehler: true });
    const r = await kommissionNachschlagenAction(t);
    if (!r.ok) setKunde({ text: r.error, fehler: true });
    else if (!r.daten) setKunde({ text: `Kommission ${t} gibt es nicht.`, fehler: true });
    else setKunde({ text: [r.daten.kunde, r.daten.projekt].filter(Boolean).join(" · ") || "Kunde unbekannt", fehler: false });
  }

  return (
    <div className="aus-grid visu-grid-2">
      <div className="aus-field">
        <label className="aus-label" htmlFor={`${idPrefix}-titel`}>Titel<span className="aus-req">*</span></label>
        <input id={`${idPrefix}-titel`} className="aus-input" value={werte.titel} onChange={(e) => onChange({ ...werte, titel: e.target.value })} aria-invalid={fieldErrors?.titel ? true : undefined} placeholder="z. B. Wohnung Müller, Küche und Wohnen" />
        {fieldErrors?.titel && <p className="aus-field-error">{fieldErrors.titel}</p>}
      </div>
      <div className="aus-field">
        <label className="aus-label" htmlFor={`${idPrefix}-nr`}>Kommissionsnummer (optional)</label>
        <input
          id={`${idPrefix}-nr`} className="aus-input is-mono" inputMode="numeric" maxLength={7} value={werte.kommission_nr}
          onChange={(e) => { onChange({ ...werte, kommission_nr: e.target.value }); if (kunde) setKunde(null); }}
          onBlur={(e) => void nachschlagen(e.target.value)}
          aria-invalid={fieldErrors?.kommission_nr || kunde?.fehler ? true : undefined}
          aria-describedby={`${idPrefix}-kunde`}
        />
        <p id={`${idPrefix}-kunde`} className={fieldErrors?.kommission_nr || kunde?.fehler ? "aus-field-error" : "aus-help"} aria-live="polite">
          {fieldErrors?.kommission_nr ?? (kunde ? (kunde.fehler ? kunde.text : `Kunde: ${kunde.text}`) : "Der Kunde wird automatisch übernommen.")}
        </p>
      </div>
      <div className="aus-field aus-span-2">
        <label className="aus-label" htmlFor={`${idPrefix}-notiz`}>Notiz (optional)</label>
        <textarea id={`${idPrefix}-notiz`} className="aus-textarea" rows={2} value={werte.notiz} onChange={(e) => onChange({ ...werte, notiz: e.target.value })} />
      </div>
    </div>
  );
}
