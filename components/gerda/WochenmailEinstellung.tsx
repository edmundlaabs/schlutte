"use client";

import { useState, useTransition } from "react";
import { speichereGerdaMailEinstellungAction } from "@/app/(app)/konto/actions";
import { WOCHENTAGE_KURZ, WOCHENTAGE_LANG, type GerdaMailEinstellung } from "@/lib/gerda/zeitplan";

/** Zeitplan der Gerda-Wochen-Mail (Konto und Admin): An/Aus, Wochentage, volle Stunde. */
export function WochenmailEinstellung({
  employeeId,
  start,
  naechster,
  kompakt = false,
}: {
  employeeId: string;
  start: GerdaMailEinstellung;
  naechster: string | null;
  kompakt?: boolean;
}) {
  const [aktiv, setAktiv] = useState(start.aktiv);
  const [tage, setTage] = useState<number[]>(start.wochentage);
  const [stunde, setStunde] = useState(start.stunde);
  const [hinweis, setHinweis] = useState<string | null>(naechster ? `Nächster Versand: ${naechster}` : start.aktiv ? null : "Ausgeschaltet.");
  const [fehler, setFehler] = useState<string | null>(null);
  const [pending, starte] = useTransition();
  const geaendert = aktiv !== start.aktiv || stunde !== start.stunde || tage.join() !== start.wochentage.join();

  const umschalten = (t: number) => setTage((v) => (v.includes(t) ? v.filter((x) => x !== t) : [...v, t].sort()));
  const speichern = () =>
    starte(async () => {
      setFehler(null);
      const r = await speichereGerdaMailEinstellungAction(employeeId, { aktiv, wochentage: tage, stunde });
      if (!r.ok) return setFehler(r.error);
      setHinweis(r.naechster ? `Gespeichert. Nächster Versand: ${r.naechster}` : "Gespeichert. Die Wochenübersicht ist ausgeschaltet.");
    });

  return (
    <div className={`gwm ${kompakt ? "is-kompakt" : ""}`}>
      <label className="gwm-schalter">
        <input type="checkbox" checked={aktiv} onChange={(e) => setAktiv(e.target.checked)} />
        <span>Wochenübersicht per Mail {aktiv ? "an" : "aus"}</span>
      </label>
      <fieldset className="gwm-tage" disabled={!aktiv}>
        <legend>Wochentage</legend>
        {WOCHENTAGE_KURZ.map((k, i) => (
          <label key={k} title={WOCHENTAGE_LANG[i]} className={tage.includes(i + 1) ? "is-an" : ""}>
            <input type="checkbox" checked={tage.includes(i + 1)} onChange={() => umschalten(i + 1)} aria-label={WOCHENTAGE_LANG[i]} />
            <span>{k}</span>
          </label>
        ))}
      </fieldset>
      <label className="gwm-stunde">
        <span>Uhrzeit</span>
        <select className="grb-input" value={stunde} disabled={!aktiv} onChange={(e) => setStunde(Number(e.target.value))}>
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={h}>{String(h).padStart(2, "0")}:00 Uhr</option>
          ))}
        </select>
      </label>
      <div className="gwm-fuss">
        <button type="button" className="grb-btn grb-btn-primary" disabled={pending || !geaendert} onClick={speichern}>
          {pending ? "Speichert …" : "Speichern"}
        </button>
        {fehler ? <p className="gwm-meldung is-warn" role="alert">{fehler}</p> : hinweis && <p className="gwm-meldung" role="status">{hinweis}</p>}
      </div>
    </div>
  );
}
