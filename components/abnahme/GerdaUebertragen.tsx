"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { gerdaVorschauAction, uebertrageInGerdaAction } from "@/app/(app)/abnahme/actions";
import type { GerdaVorschauAnsicht } from "@/lib/data/abnahme-gerda";

const tt = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "");

/**
 * „In Gerda übertragen“ (1.27.0): Knopf mit Vorschau-Dialog (Person, Anzahl, Punkte, ausgelassene).
 * Nach der ersten Übertragung „x neue Punkte zu Gerda hinzufügen“.
 */
export function GerdaUebertragen({ protokollId, start, gerdaZugriff }: { protokollId: string; start: GerdaVorschauAnsicht; gerdaZugriff: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(start);
  const [offen, setOffen] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);
  const [pending, starte] = useTransition();
  if (start.nichtBereit) return null;

  const oeffnen = () =>
    starte(async () => {
      setFehler(null);
      setErfolg(null);
      const r = await gerdaVorschauAction(protokollId);
      if (r.ok) setV(r.data);
      else setFehler(r.error);
      setOffen(true);
    });

  const uebertragen = () =>
    starte(async () => {
      setFehler(null);
      const r = await uebertrageInGerdaAction(protokollId);
      if (!r.ok) {
        setFehler(r.error);
        return;
      }
      setOffen(false);
      setErfolg(r.data.neu > 0 ? `${r.data.neu} ${r.data.neu === 1 ? "Punkt" : "Punkte"} in Gerda bei ${r.data.person}.` : "Nichts Neues – alles schon in Gerda.");
      const neu = await gerdaVorschauAction(protokollId);
      if (neu.ok) setV(neu.data);
      router.refresh();
    });

  const fertig = v.bereits > 0 && v.neu.length === 0;
  return (
    <div className="abn-gerda">
      <div className="aus-actions">
        <button type="button" className={`aus-btn ${fertig ? "aus-btn-quiet" : "aus-btn-secondary"}`} disabled={pending} onClick={oeffnen}>
          {pending && !offen ? "Einen Moment …" : v.knopf}
        </button>
        {v.bereits > 0 && gerdaZugriff && <Link className="aus-btn aus-btn-quiet" href="/gerda">Gerda öffnen</Link>}
      </div>
      {erfolg && <p className="aus-muted" role="status">{erfolg}</p>}
      {fehler && !offen && <p className="aus-field-error" role="alert">{fehler}</p>}
      {offen && (
        <div className="abn-modal" role="dialog" aria-modal="true" aria-labelledby="abn-gerda-titel" onMouseDown={(e) => e.target === e.currentTarget && !pending && setOffen(false)}>
          <div className="abn-modal-card">
            <h2 id="abn-gerda-titel" className="aus-h2">{v.bereits > 0 ? "Neue Punkte zu Gerda hinzufügen" : "In Gerda übertragen"}</h2>
            {v.blockiert ? (
              <p className="aus-field-error" role="alert">{v.blockiert}</p>
            ) : (
              <>
                <p>
                  {v.bereits > 0 ? (
                    <><strong>{v.neu.length}</strong> {v.neu.length === 1 ? "neuer Punkt kommt" : "neue Punkte kommen"} als Teilaufgaben unter die bestehende Hauptaufgabe bei <strong>{v.person}</strong>.</>
                  ) : (
                    <>Eine Hauptaufgabe mit <strong>{v.neu.length}</strong> {v.neu.length === 1 ? "Teilaufgabe" : "Teilaufgaben"} für <strong>{v.person}</strong>{v.mitarbeiterName ? ` (${v.mitarbeiterName})` : ""}.</>
                  )}
                </p>
                <ul className="aus-list abn-gerda-liste">
                  {v.neu.map((p) => (
                    <li key={p.id} className="aus-item">
                      <span className="aus-item-main">
                        <span>{p.text}</span>
                        <span className="aus-item-meta">{[p.art, p.frist && `bis ${tt(p.frist)}`].filter(Boolean).join(" · ")}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="aus-muted">„Behoben“ in der Mängelliste hakt die Teilaufgabe in Gerda ab. Ein Haken in Gerda ändert die Mängelliste nicht – das Nachher-Foto bleibt nötig.</p>
              </>
            )}
            {v.ausgelassen.length > 0 && (
              <details className="abn-gerda-ausgelassen">
                <summary>{v.ausgelassen.length} {v.ausgelassen.length === 1 ? "Punkt wird" : "Punkte werden"} nicht übertragen</summary>
                <ul className="aus-list">
                  {v.ausgelassen.map((a, i) => (
                    <li key={i} className="aus-item"><span className="aus-item-main"><span>{a.text}</span><span className="aus-item-meta">{a.grund}</span></span></li>
                  ))}
                </ul>
              </details>
            )}
            {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
            <div className="aus-actions abn-modal-actions">
              <button type="button" className="aus-btn aus-btn-secondary" disabled={pending} onClick={() => setOffen(false)}>{v.blockiert ? "Schließen" : "Abbrechen"}</button>
              {!v.blockiert && (
                <button type="button" className="aus-btn aus-btn-primary" disabled={pending} onClick={uebertragen}>
                  {pending ? "Wird übertragen …" : v.bereits > 0 ? `${v.neu.length} hinzufügen` : "Übertragen"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
