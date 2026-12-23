"use client";

import { arbeitszeitSpeichern } from "@/app/(app)/wochenplanung/einstellungen/actions";
import { AktionsForm } from "@/components/urlaub/AktionsForm";
import { WOCHENTAGE } from "@/lib/wochenplanung/arbeitszeit";
import type { Arbeitszeit } from "@/lib/wochenplanung/typen";

/** Ganze Woche ab einem Datum. Gibt es für Person und Datum schon einen Satz, wird er ersetzt. */
export function ArbeitszeitForm({ personen, vorlage }: { personen: { id: string; name: string }[]; vorlage: Arbeitszeit[] }) {
  return (
    <AktionsForm action={arbeitszeitSpeichern} label="Arbeitszeit speichern" zuruecksetzen={false}>
      <label className="aus-field"><span className="aus-label">Gilt für</span>
        <select name="employeeId" className="aus-select" defaultValue="">
          <option value="">Alle ohne eigene Arbeitszeit</option>
          {personen.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="aus-field"><span className="aus-label">Gültig ab</span>
        <input type="date" name="gueltigAb" className="aus-input" required />
      </label>
      <div className="urlaub-tabelle-wrap" style={{ flexBasis: "100%" }}>
        <table className="urlaub-tabelle" style={{ minWidth: 620 }}>
          <thead><tr><th>Tag</th><th>Beginn</th><th>Ende</th><th>Pause ab</th><th>Pause (Min.)</th></tr></thead>
          <tbody>
            {WOCHENTAGE.map((tag, i) => {
              const t = i + 1;
              const v = vorlage.find((z) => z.wochentag === t);
              return (
                <tr key={tag}>
                  <td>{tag}</td>
                  <td><input type="time" name={`von${t}`} defaultValue={v?.von} className="aus-input" aria-label={`${tag}: Beginn`} /></td>
                  <td><input type="time" name={`bis${t}`} defaultValue={v?.bis} className="aus-input" aria-label={`${tag}: Ende`} /></td>
                  <td><input type="time" name={`pauseAb${t}`} defaultValue={v?.pauseAb ?? undefined} className="aus-input" aria-label={`${tag}: Pause ab`} /></td>
                  <td><input type="number" min={0} step={1} name={`pauseMin${t}`} defaultValue={v?.pauseMin || undefined} className="aus-input" aria-label={`${tag}: Pause in Minuten`} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </AktionsForm>
  );
}
