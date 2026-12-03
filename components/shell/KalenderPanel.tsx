"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BUNDESLAENDER, KANTONE, STANDARD_AUSWAHL, feiertageImMonat, gruppiereFeiertage, kalenderwoche, leseAuswahl, monatsWochen,
  type Bundesland, type FeiertagsAuswahl, type Kanton,
} from "@/lib/feiertage";
import "@/styles/kalender.css";

const SPEICHER = "schlutte-kalender-feiertage";
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function heuteIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const datumKurz = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;

function ladeAuswahl(): FeiertagsAuswahl {
  try {
    const roh = window.localStorage.getItem(SPEICHER);
    return roh ? leseAuswahl(JSON.parse(roh)) : STANDARD_AUSWAHL;
  } catch {
    return STANDARD_AUSWAHL;
  }
}

/**
 * Kalender im Seitenpanel (alle Apps): Monatsansicht mit ISO-Kalenderwochen und Feiertagen DE/CH.
 * Feiertage werden lokal berechnet (offline); die Auswahl merkt sich das Gerät (localStorage).
 */
export function KalenderPanel({ onClose }: { onClose: () => void }) {
  const heute = heuteIso();
  const [jahr, setJahr] = useState(Number(heute.slice(0, 4)));
  const [monat, setMonat] = useState(Number(heute.slice(5, 7)));
  const [auswahl, setAuswahl] = useState<FeiertagsAuswahl>(STANDARD_AUSWAHL);
  const [einstellungen, setEinstellungen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    queueMicrotask(() => setAuswahl(ladeAuswahl()));
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function speichere(a: FeiertagsAuswahl) {
    setAuswahl(a);
    try {
      window.localStorage.setItem(SPEICHER, JSON.stringify(a));
    } catch {
      /* privater Modus o. Ä.: Auswahl gilt nur bis zum Schließen */
    }
  }

  function blaettern(n: number) {
    const m = monat - 1 + n;
    setJahr(jahr + Math.floor(m / 12));
    setMonat((((m % 12) + 12) % 12) + 1);
  }

  const wochen = useMemo(() => monatsWochen(jahr, monat), [jahr, monat]);
  const feiertage = useMemo(() => feiertageImMonat(jahr, monat, auswahl), [jahr, monat, auswahl]);
  const gruppiert = useMemo(() => gruppiereFeiertage(feiertage), [feiertage]);
  const amTag = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const g of gruppiert) m.set(g.datum, [...(m.get(g.datum) ?? []), `${g.name} (${g.land}${g.land === "CH" ? `: ${g.regionen.join(", ")}` : ` ${g.regionen.join(", ")}`})`]);
    return m;
  }, [gruppiert]);
  const praefix = `${jahr}-${String(monat).padStart(2, "0")}-`;

  return (
    <div className="kal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="kal-panel" role="dialog" aria-modal="true" aria-label="Kalender" tabIndex={-1} ref={panel}>
        <header className="kal-kopf">
          <h2>Kalender</h2>
          <button type="button" className="kal-x" aria-label="Kalender schließen" onClick={onClose}>×</button>
        </header>

        <div className="kal-nav">
          <button type="button" aria-label="Ein Jahr zurück" onClick={() => setJahr(jahr - 1)}>«</button>
          <button type="button" aria-label="Einen Monat zurück" onClick={() => blaettern(-1)}>‹</button>
          <strong aria-live="polite">{MONATE[monat - 1]} {jahr}</strong>
          <button type="button" aria-label="Einen Monat vor" onClick={() => blaettern(1)}>›</button>
          <button type="button" aria-label="Ein Jahr vor" onClick={() => setJahr(jahr + 1)}>»</button>
          <button
            type="button"
            className="kal-heute"
            onClick={() => {
              setJahr(Number(heute.slice(0, 4)));
              setMonat(Number(heute.slice(5, 7)));
            }}
          >
            Heute
          </button>
        </div>

        <table className="kal-tabelle">
          <thead>
            <tr>
              <th scope="col" className="kal-kw" title="Kalenderwoche (ISO 8601)">KW</th>
              {WT.map((w, i) => <th scope="col" key={w} className={i >= 5 ? "is-we" : undefined}>{w}</th>)}
            </tr>
          </thead>
          <tbody>
            {wochen.map((w) => (
              <tr key={w[0]}>
                <th scope="row" className="kal-kw">{kalenderwoche(w[0])}</th>
                {w.map((d, i) => {
                  const ft = amTag.get(d);
                  const cls = [
                    d.startsWith(praefix) ? "" : "is-fremd",
                    i >= 5 ? "is-we" : "",
                    d === heute ? "is-heute" : "",
                    ft ? "is-feiertag" : "",
                  ].filter(Boolean).join(" ");
                  return (
                    <td key={d} className={cls || undefined} title={ft?.join(" · ")} aria-current={d === heute ? "date" : undefined}>
                      <span className="kal-zahl">{Number(d.slice(8, 10))}</span>
                      {ft && <span className="kal-punkt" aria-label={ft.join(" · ")} />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <section className="kal-liste" aria-label="Feiertage im Monat">
          <h3>Feiertage im {MONATE[monat - 1]}</h3>
          {!auswahl.de && !auswahl.ch ? (
            <p className="kal-leer">Keine Feiertage eingeblendet.</p>
          ) : gruppiert.length === 0 ? (
            <p className="kal-leer">Keine Feiertage in diesem Monat.</p>
          ) : (
            <ul>
              {gruppiert.map((g) => (
                <li key={`${g.datum}-${g.land}-${g.name}`}>
                  <span className="kal-ldatum">{datumKurz(g.datum)}</span>
                  <span>{g.name}</span>
                  <span className={`kal-tag kal-tag-${g.land.toLowerCase()}`}>
                    {g.land === "DE" ? `DE · ${g.regionen.join(", ")}` : g.regionen.includes("CH") ? "CH" : `CH · ${g.regionen.join(", ")}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="kal-einst">
          <button type="button" className="kal-einst-knopf" aria-expanded={einstellungen} onClick={() => setEinstellungen(!einstellungen)}>
            Feiertage einstellen {einstellungen ? "▴" : "▾"}
          </button>
          {einstellungen && (
            <div className="kal-einst-inhalt">
              <label className="kal-schalter">
                <input type="checkbox" checked={auswahl.de} onChange={(e) => speichere({ ...auswahl, de: e.target.checked })} />
                Feiertage Deutschland
              </label>
              {auswahl.de && (
                <label className="kal-feld">
                  <span>Bundesland</span>
                  <select value={auswahl.bundesland} onChange={(e) => speichere({ ...auswahl, bundesland: e.target.value as Bundesland })}>
                    {(Object.entries(BUNDESLAENDER) as [Bundesland, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
              )}
              <label className="kal-schalter">
                <input type="checkbox" checked={auswahl.ch} onChange={(e) => speichere({ ...auswahl, ch: e.target.checked })} />
                Feiertage Schweiz (Bundesfeiertag + Kantone)
              </label>
              {auswahl.ch && (
                <fieldset className="kal-kantone">
                  <legend>Kantone</legend>
                  {(Object.entries(KANTONE) as [Kanton, string][]).map(([k, v]) => (
                    <label key={k} title={v}>
                      <input
                        type="checkbox"
                        checked={auswahl.kantone.includes(k)}
                        onChange={(e) =>
                          speichere({ ...auswahl, kantone: e.target.checked ? [...auswahl.kantone, k].sort() : auswahl.kantone.filter((x) => x !== k) })
                        }
                      />
                      {k}
                    </label>
                  ))}
                </fieldset>
              )}
              <p className="kal-hinweis">Feiertage werden auf dem Gerät berechnet (auch offline). Die Auswahl gilt nur für dieses Gerät.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
