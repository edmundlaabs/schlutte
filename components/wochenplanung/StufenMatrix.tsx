"use client";

import { stufeSpeichern } from "@/app/(app)/wochenplanung/einstellungen/actions";
import { Meldung, useAktion } from "@/components/urlaub/useAktion";
import { STUFEN_TEXT, type Qualifikation, type QualifikationStufe } from "@/lib/wochenplanung/typen";

export function StufenMatrix({ personen, liste, stufen, bearbeitbar }: {
  personen: { id: string; name: string }[];
  liste: Qualifikation[];
  stufen: QualifikationStufe[];
  bearbeitbar: boolean;
}) {
  const { pending, result, ausfuehren } = useAktion();
  const wert = new Map(stufen.map((s) => [`${s.employeeId}|${s.qualifikationId}`, s.stufe]));
  return (
    <>
      <p className="aus-help">{STUFEN_TEXT.map((t, i) => `${i} = ${t}`).join(" · ")}</p>
      <div className="urlaub-tabelle-wrap">
        <table className="urlaub-tabelle">
          <thead><tr><th scope="col">Qualifikation</th>{personen.map((p) => <th key={p.id} scope="col">{p.name}</th>)}</tr></thead>
          <tbody>
            {liste.map((q) => (
              <tr key={q.id}>
                <th scope="row">{q.name}</th>
                {personen.map((p) => {
                  const stufe = wert.get(`${p.id}|${q.id}`);
                  if (!bearbeitbar) return <td key={p.id}>{stufe ?? "–"}</td>;
                  return (
                    <td key={p.id}>
                      {/* key: nach einem Fehler springt die Auswahl auf den gespeicherten Wert zurück */}
                      <select key={`${stufe}-${result?.ok === false}`} className="aus-select" style={{ minWidth: 76 }} defaultValue={stufe ?? ""} disabled={pending}
                        aria-label={`${q.name}, ${p.name}`}
                        onChange={(e) => { const neu = Number(e.target.value); ausfuehren(() => stufeSpeichern(p.id, q.id, neu)); }}>
                        {stufe === undefined && <option value="" disabled>–</option>}
                        {STUFEN_TEXT.map((_, i) => <option key={i} value={i}>{i}</option>)}
                      </select>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Meldung result={result} />
    </>
  );
}
