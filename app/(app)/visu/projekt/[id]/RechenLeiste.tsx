"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { abgleichAction, rechenEinstellungenAction, rechnenAction, wartendeAbbrechenAction } from "../../actions";
import { formatUsd } from "@/lib/visu/auftrag";

export type PresetOption = { id: string; name: string; beschreibung: string };
export type ModellOption = { key: string; label: string; preis_usd: number; aufloesung: string };

/** Presets und Modelle des Projekts, „Alle rechnen“ mit Kostenschätzung, laufender Abgleich. */
export function RechenLeiste({
  projektId, gesperrt, presets, optionen, modelle, gewaehlt, anzahlAnsichten, offen, wartend, bestaetigenAb, zugangFehlt, diagnose, zugangAbgelehnt,
}: {
  projektId: string;
  gesperrt: boolean;
  presets: { boden_id: string | null; wand_id: string | null; licht_id: string | null };
  optionen: Record<"boden" | "wand" | "licht", PresetOption[]>;
  modelle: ModellOption[];
  gewaehlt: string[];
  anzahlAnsichten: number;
  offen: number;
  wartend: number;
  bestaetigenAb: number | null;
  zugangFehlt: boolean;
  diagnose?: string | null;
  zugangAbgelehnt?: boolean;
}) {
  const router = useRouter();
  const [wahl, setWahl] = useState(presets);
  const [mod, setMod] = useState<string[]>(gewaehlt);
  const [meldung, setMeldung] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const geaendert = JSON.stringify(wahl) !== JSON.stringify(presets) || [...mod].sort().join() !== [...gewaehlt].sort().join();
  const gewaehlteModelle = modelle.filter((m) => gewaehlt.includes(m.key));
  const kosten = gewaehlteModelle.reduce((s, m) => s + m.preis_usd, 0) * anzahlAnsichten;

  useAbgleich(projektId, offen > 0);

  const speichern = () =>
    startTransition(async () => {
      const r = await rechenEinstellungenAction(projektId, { ...wahl, modelle: mod });
      setMeldung(r.ok ? { ok: true, text: "Gespeichert." } : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });

  const alleRechnen = () => {
    if (bestaetigenAb !== null && kosten >= bestaetigenAb && !window.confirm(`${anzahlAnsichten * gewaehlteModelle.length} Bilder rechnen, etwa ${formatUsd(kosten)}?`)) return;
    startTransition(async () => {
      const r = await rechnenAction(projektId, null);
      setMeldung(r.ok ? { ok: true, text: `${r.daten.angelegt} Berechnung${r.daten.angelegt === 1 ? "" : "en"} gestartet.` } : { ok: false, text: r.error });
      router.refresh();
    });
  };

  const KAT: { key: "boden" | "wand" | "licht"; titel: string }[] = [
    { key: "boden", titel: "Boden" }, { key: "wand", titel: "Wand und Decke" }, { key: "licht", titel: "Licht" },
  ];

  return (
    <section className="aus-card" aria-labelledby="visu-rechnen-titel">
      <div className="aus-card-head"><h2 id="visu-rechnen-titel" className="aus-card-title">Rechnen</h2></div>
      {zugangFehlt && <div className="aus-note is-warn" role="status"><div className="aus-note-body"><p>Der Higgsfield-Zugang ist noch nicht eingerichtet. Rechnen geht erst, wenn CEO/Admin ihn hinterlegt hat.</p>{diagnose && <p className="aus-help">{diagnose}</p>}</div></div>}
      {zugangAbgelehnt && !zugangFehlt && <div className="aus-note is-danger" role="alert"><div className="aus-note-body"><p>Higgsfield hat die Zugangsdaten abgelehnt. Bitte Schlüssel-ID und Secret in Vercel prüfen.</p>{diagnose && <p className="aus-help">{diagnose}</p>}</div></div>}
      {meldung && <div className={`aus-note ${meldung.ok ? "is-success" : "is-danger"}`} role={meldung.ok ? "status" : "alert"}><div className="aus-note-body"><p>{meldung.text}</p></div></div>}
      <div className="aus-grid visu-grid-3">
        {KAT.map((k) => (
          <div className="aus-field" key={k.key}>
            <label className="aus-label" htmlFor={`vr-${k.key}`}>{k.titel}</label>
            <select id={`vr-${k.key}`} className="aus-select" value={wahl[`${k.key}_id`] ?? ""} disabled={gesperrt || pending}
              onChange={(e) => setWahl({ ...wahl, [`${k.key}_id`]: e.target.value || null })}>
              <option value="">Standard</option>
              {optionen[k.key].map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
            <p className="aus-help">{optionen[k.key].find((o) => o.id === wahl[`${k.key}_id`])?.beschreibung ?? ""}</p>
          </div>
        ))}
      </div>
      <fieldset className="visu-modellwahl" disabled={gesperrt || pending}>
        <legend className="aus-label">Modelle (je Ansicht wird mit jedem gewählten Modell gerechnet)</legend>
        {modelle.map((m) => (
          <label key={m.key} className="aus-check">
            <input type="checkbox" checked={mod.includes(m.key)} onChange={(e) => setMod(e.target.checked ? [...mod, m.key] : mod.filter((x) => x !== m.key))} />
            <span>{m.label} <span className="aus-item-meta">{m.aufloesung} · {formatUsd(m.preis_usd)}</span></span>
          </label>
        ))}
      </fieldset>
      <div className="aus-row">
        {geaendert && <button type="button" className="aus-btn aus-btn-secondary" onClick={speichern} disabled={gesperrt || pending}>Auswahl speichern</button>}
        <button type="button" className="aus-btn aus-btn-primary" onClick={alleRechnen} disabled={gesperrt || pending || geaendert || zugangFehlt || !anzahlAnsichten || !gewaehlteModelle.length}>
          {pending ? "Startet …" : `Alle rechnen · ${anzahlAnsichten * gewaehlteModelle.length} Bilder · ca. ${formatUsd(kosten)}`}
        </button>
        {wartend > 0 && !gesperrt && (
          <button type="button" className="aus-btn aus-btn-quiet" disabled={pending}
            onClick={() => startTransition(async () => { const r = await wartendeAbbrechenAction(projektId); setMeldung(r.ok ? { ok: true, text: `${r.daten.anzahl} wartende abgebrochen.` } : { ok: false, text: r.error }); router.refresh(); })}>
            {wartend} wartende abbrechen
          </button>
        )}
        {offen > 0 && <span className="aus-item-meta" role="status">{offen} in Arbeit – Ergebnisse erscheinen automatisch.</span>}
      </div>
      {geaendert && <p className="aus-help">Erst die Auswahl speichern, dann rechnen.</p>}
    </section>
  );
}

/** Solange Versionen offen sind: alle 8 s beim Anbieter abgleichen und die Seite neu laden. */
function useAbgleich(projektId: string, aktiv: boolean) {
  const router = useRouter();
  const laeuft = useRef(false);
  useEffect(() => {
    if (!aktiv) return;
    let ende = false;
    const takt = window.setInterval(async () => {
      if (laeuft.current || document.hidden) return;
      laeuft.current = true;
      try {
        await abgleichAction(projektId);
        if (!ende) router.refresh();
      } finally {
        laeuft.current = false;
      }
    }, 8000);
    return () => { ende = true; window.clearInterval(takt); };
  }, [aktiv, projektId, router]);
}
