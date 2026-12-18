"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setzeGerdaPersonAction } from "@/app/(app)/admin/gerda-mails/actions";

/**
 * Gerda-Person eines Mitarbeiters (Admin). Ohne Zuordnung ist ein Vorschlag (per Vorname) vorausgewählt, gilt aber erst
 * nach „Zuordnen“.
 */
export function GerdaPersonWahl({ employeeId, aktuell, vorschlag, personen }: { employeeId: string; aktuell: string | null; vorschlag: string | null; personen: string[] }) {
  const router = useRouter();
  const [wert, setWert] = useState(aktuell ?? vorschlag ?? "");
  const [fehler, setFehler] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, starte] = useTransition();
  const geaendert = (wert || null) !== (aktuell ?? null);

  const speichern = () =>
    starte(async () => {
      setFehler(null);
      setOk(null);
      const r = await setzeGerdaPersonAction(employeeId, wert || null);
      if (!r.ok) return setFehler(r.error);
      setOk(wert ? `Zugeordnet: ${wert}` : "Zuordnung gelöst.");
      router.refresh();
    });

  return (
    <div className="gmv-person">
      <label htmlFor={`gp-${employeeId}`}>Gerda-Person</label>
      <select id={`gp-${employeeId}`} className="grb-input" value={wert} onChange={(e) => setWert(e.target.value)}>
        <option value="">– keine –</option>
        {personen.map((p) => <option key={p} value={p}>{p}</option>)}
      </select>
      {!aktuell && vorschlag && wert === vorschlag && <span className="upd-chip is-info">Vorschlag – noch nicht gespeichert</span>}
      <button type="button" className="grb-btn grb-btn-ghost" disabled={pending || !geaendert} onClick={speichern}>
        {pending ? "Speichert …" : wert ? "Zuordnen" : "Lösen"}
      </button>
      {fehler && <span className="upd-klein is-warn" role="alert">{fehler}</span>}
      {ok && <span className="upd-klein" role="status">{ok}</span>}
    </div>
  );
}
