"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ProjektFelder, type ProjektWerte } from "@/components/visu/ProjektFelder";
import { projektAendernAction } from "../../actions";

/** Projektangaben ändern (aufklappbar). */
export function ProjektKopf({ id, start, kunde, gesperrt }: { id: string; start: ProjektWerte; kunde: string | null; gesperrt: boolean }) {
  const router = useRouter();
  const [offen, setOffen] = useState(false);
  const [werte, setWerte] = useState(start);
  const [ergebnis, setErgebnis] = useState<{ ok: boolean; text: string; felder?: Record<string, string> } | null>(null);
  const [pending, startTransition] = useTransition();
  if (gesperrt) return null;

  if (!offen) {
    return (
      <div className="aus-row">
        <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => setOffen(true)}>Angaben bearbeiten</button>
        {ergebnis?.ok && <span className="aus-field-ok" role="status">{ergebnis.text}</span>}
      </div>
    );
  }
  return (
    <section className="aus-card">
      {ergebnis && !ergebnis.ok && <div className="aus-note is-danger" role="alert"><div className="aus-note-body"><p>{ergebnis.text}</p></div></div>}
      <ProjektFelder werte={werte} onChange={setWerte} fieldErrors={ergebnis?.felder} startKunde={kunde} idPrefix="vpk" />
      <div className="aus-row">
        <button
          type="button" className="aus-btn aus-btn-primary aus-btn-sm" disabled={pending}
          onClick={() => startTransition(async () => {
            const r = await projektAendernAction(id, werte);
            if (!r.ok) return setErgebnis({ ok: false, text: r.error, felder: r.fieldErrors });
            setErgebnis({ ok: true, text: "Gespeichert." });
            setOffen(false);
            router.refresh();
          })}
        >{pending ? "Speichert …" : "Speichern"}</button>
        <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => { setOffen(false); setWerte(start); setErgebnis(null); }}>Abbrechen</button>
      </div>
    </section>
  );
}
