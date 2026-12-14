"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { GuthabenStand, VisuEinstellungen } from "@/lib/visu/einstellungen";
import { useWarteAnzeige } from "@/components/ui/useWarteAnzeige";
import { speichereEinstellungenAction, type EinstellungenErgebnis } from "./actions";

type ModellZeile = { key: string; label: string; modell_id: string; aufloesung: string; parameter: string; preis_usd: string; aktiv: boolean; standard: boolean };
type PresetOption = { id: string; kategorie: string; name: string };

const zuText = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));
const usd = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "USD" });

function zeilenAus(e: VisuEinstellungen): ModellZeile[] {
  return e.modelle.map((m) => ({
    key: m.key, label: m.label, modell_id: m.modell_id, aufloesung: m.aufloesung,
    parameter: Object.keys(m.parameter).length ? JSON.stringify(m.parameter) : "",
    preis_usd: zuText(m.preis_usd), aktiv: m.aktiv, standard: e.standard_modelle.includes(m.key),
  }));
}

export function EinstellungenForm({ start, stand, presets }: { start: VisuEinstellungen; stand: GuthabenStand | null; presets: PresetOption[] }) {
  const [e, setE] = useState(start);
  const [modelle, setModelle] = useState<ModellZeile[]>(() => zeilenAus(start));
  const [ergebnis, setErgebnis] = useState<EinstellungenErgebnis | null>(null);
  const [pending, startTransition] = useTransition();
  useWarteAnzeige(pending, "Wird gespeichert");

  // Zahlenfelder als Text halten (Komma erlaubt), erst der Server prüft und wandelt.
  const [zahlen, setZahlen] = useState<Record<string, string>>(() => ({
    max_parallel: String(start.max_parallel),
    kosten_bestaetigung_ab_usd: zuText(start.kosten_bestaetigung_ab_usd),
    monatsbudget_usd: zuText(start.monatsbudget_usd),
    guthaben_warnung_prozent: zuText(start.guthaben_warnung_prozent),
    guthaben_aufgeladen_usd: zuText(start.guthaben_aufgeladen_usd),
    qc_kanten_schwelle: zuText(start.qc_kanten_schwelle),
    aufbewahrung_tage_zwischenstaende: String(start.aufbewahrung_tage_zwischenstaende),
  }));
  const fehler = (k: string) => ergebnis?.fieldErrors?.[k];
  const zahl = (k: string) => (zahlen[k] ?? "").trim().replace(",", ".");

  function absenden(ev: FormEvent) {
    ev.preventDefault();
    startTransition(async () => {
      const res = await speichereEinstellungenAction({
        ...e,
        max_parallel: zahl("max_parallel"),
        kosten_bestaetigung_ab_usd: zahl("kosten_bestaetigung_ab_usd"),
        monatsbudget_usd: zahl("monatsbudget_usd"),
        guthaben_warnung_prozent: zahl("guthaben_warnung_prozent"),
        guthaben_aufgeladen_usd: zahl("guthaben_aufgeladen_usd"),
        guthaben_aufgeladen_am: e.guthaben_aufgeladen_am ?? "",
        qc_kanten_schwelle: zahl("qc_kanten_schwelle"),
        aufbewahrung_tage_zwischenstaende: zahl("aufbewahrung_tage_zwischenstaende"),
        standard_modelle: modelle.filter((m) => m.standard).map((m) => m.key.trim().toLowerCase()),
        modelle: modelle.map((m) => ({ ...m, preis_usd: m.preis_usd.replace(",", ".") })),
      });
      setErgebnis(res);
      if (res.ok && res.einstellungen) {
        setE(res.einstellungen);
        setModelle(zeilenAus(res.einstellungen));
      }
    });
  }

  const zahlFeld = (k: string, label: string, hilfe?: string, einheit?: string) => (
    <div className="aus-field">
      <label className="aus-label" htmlFor={`ve-${k}`}>{label}{einheit ? ` (${einheit})` : ""}</label>
      <input
        id={`ve-${k}`} className="aus-input is-amount" inputMode="decimal" value={zahlen[k] ?? ""}
        aria-invalid={fehler(k) ? true : undefined}
        onChange={(ev) => setZahlen((z) => ({ ...z, [k]: ev.target.value }))}
      />
      {fehler(k) ? <p className="aus-field-error">{fehler(k)}</p> : hilfe ? <p className="aus-help">{hilfe}</p> : null}
    </div>
  );
  const schalter = (k: "auto_qc" | "auto_retry" | "mail_bei_fertig", label: string) => (
    <label className="aus-check">
      <input type="checkbox" checked={e[k]} onChange={(ev) => setE((x) => ({ ...x, [k]: ev.target.checked }))} />
      <span>{label}</span>
    </label>
  );
  const setModell = (i: number, patch: Partial<ModellZeile>) => setModelle((ms) => ms.map((m, j) => (j === i ? { ...m, ...patch } : m)));

  return (
    <form className="aus-form" onSubmit={absenden} noValidate>
      {ergebnis?.error && <div className="aus-note is-danger" role="alert"><div className="aus-note-body"><p>{ergebnis.error}</p></div></div>}
      {ergebnis?.ok && <div className="aus-note is-success" role="status"><div className="aus-note-body"><p>{ergebnis.message}</p></div></div>}

      <section className="aus-card">
        <div className="aus-card-head"><h2 className="aus-card-title">Modelle</h2><span className="aus-index">01</span></div>
        <p className="aus-help">
          Jede Ansicht wird mit allen ausgewählten Modellen gleichzeitig gerechnet, zum Vergleich. „Standard“ = bei neuen Projekten vorausgewählt.
          Modell-ID und Parameter laut Higgsfield-API (open.higgsfield.ai). Nano Banana gibt es dort derzeit nicht.
        </p>
        {fehler("modelle") && <p className="aus-field-error">{fehler("modelle")}</p>}
        <div className="visu-modelle">
          <table className="visu-tabelle">
            <thead>
              <tr><th>Aktiv</th><th>Standard</th><th>Schlüssel</th><th>Name</th><th>Modell-ID</th><th>Auflösung</th><th>Parameter (JSON)</th><th>USD/Bild</th><th></th></tr>
            </thead>
            <tbody>
              {modelle.map((m, i) => (
                <tr key={i}>
                  <td><input type="checkbox" aria-label={`${m.label || "Modell"} aktiv`} checked={m.aktiv} onChange={(ev) => setModell(i, { aktiv: ev.target.checked })} /></td>
                  <td><input type="checkbox" aria-label={`${m.label || "Modell"} Standard`} checked={m.standard} onChange={(ev) => setModell(i, { standard: ev.target.checked })} /></td>
                  <td><input className="aus-input is-mono" aria-label="Schlüssel" value={m.key} onChange={(ev) => setModell(i, { key: ev.target.value })} size={9} /></td>
                  <td><input className="aus-input" aria-label="Name" value={m.label} onChange={(ev) => setModell(i, { label: ev.target.value })} size={16} /></td>
                  <td><input className="aus-input is-mono" aria-label="Modell-ID" value={m.modell_id} onChange={(ev) => setModell(i, { modell_id: ev.target.value })} size={28} /></td>
                  <td><input className="aus-input is-mono" aria-label="Auflösung" value={m.aufloesung} onChange={(ev) => setModell(i, { aufloesung: ev.target.value })} size={4} /></td>
                  <td>
                    <input className="aus-input is-mono" aria-label="Parameter" value={m.parameter} onChange={(ev) => setModell(i, { parameter: ev.target.value })} size={26} placeholder='{"aspect_ratio":"auto"}' aria-invalid={fehler(`modell_${i}`) ? true : undefined} />
                    {fehler(`modell_${i}`) && <p className="aus-field-error">{fehler(`modell_${i}`)}</p>}
                  </td>
                  <td><input className="aus-input is-amount" aria-label="Preis je Bild" inputMode="decimal" value={m.preis_usd} onChange={(ev) => setModell(i, { preis_usd: ev.target.value })} size={6} /></td>
                  <td><button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => setModelle((ms) => ms.filter((_, j) => j !== i))} aria-label={`${m.label || "Modell"} entfernen`}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="aus-row">
          <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => setModelle((ms) => [...ms, { key: "", label: "", modell_id: "", aufloesung: "2k", parameter: '{"aspect_ratio":"auto"}', preis_usd: "", aktiv: true, standard: false }])}>
            + Modell
          </button>
        </div>
        {zahlFeld("max_parallel", "Gleichzeitige Aufträge", "Obergrenze für parallele Aufträge an Higgsfield (Konto-Limit beachten).")}
      </section>

      <section className="aus-card">
        <div className="aus-card-head"><h2 className="aus-card-title">Kosten und Guthaben</h2><span className="aus-index">02</span></div>
        <p className="aus-help">
          Higgsfield meldet das Guthaben nicht über die Schnittstelle. Die App schätzt es: aufgeladener Betrag minus Kosten aller Berechnungen seit dem Aufladedatum.
          {stand && <> Aktuell geschätzt: <strong>{usd(stand.rest)}</strong> von {usd(stand.aufgeladen)} ({Math.round(stand.prozent)} %).</>}
        </p>
        <div className="aus-grid visu-grid-2">
          {zahlFeld("guthaben_aufgeladen_usd", "Aufgeladenes Guthaben", "Leer = keine Guthaben-Warnung.", "USD")}
          <div className="aus-field">
            <label className="aus-label" htmlFor="ve-aufgeladen-am">Aufgeladen am</label>
            <input id="ve-aufgeladen-am" type="date" className="aus-input" value={e.guthaben_aufgeladen_am ?? ""} onChange={(ev) => setE((x) => ({ ...x, guthaben_aufgeladen_am: ev.target.value || null }))} aria-invalid={fehler("guthaben_aufgeladen_am") ? true : undefined} />
            {fehler("guthaben_aufgeladen_am") && <p className="aus-field-error">{fehler("guthaben_aufgeladen_am")}</p>}
          </div>
          {zahlFeld("guthaben_warnung_prozent", "Warnung unter", "Hinweis in der App, wenn weniger übrig ist.", "%")}
          {zahlFeld("kosten_bestaetigung_ab_usd", "Bestätigung vor dem Rechnen ab", "Leer = ohne Rückfrage rechnen.", "USD")}
          {zahlFeld("monatsbudget_usd", "Monatsbudget", "Leer = kein Budget.", "USD")}
        </div>
      </section>

      <section className="aus-card">
        <div className="aus-card-head"><h2 className="aus-card-title">Prüfung</h2><span className="aus-index">03</span></div>
        {schalter("auto_qc", "Ergebnisse automatisch prüfen (Kanten und Inhalt)")}
        {schalter("auto_retry", "Bei „Fehler“ einmal automatisch neu rechnen, mit verschärftem Prompt")}
        {zahlFeld("qc_kanten_schwelle", "Schwelle Kanten-Übereinstimmung", "0 bis 1; darunter „Warnung: Geometrie“.")}
      </section>

      <section className="aus-card">
        <div className="aus-card-head"><h2 className="aus-card-title">Standard-Presets</h2><span className="aus-index">04</span></div>
        <div className="aus-grid visu-grid-2">
          {(["boden", "wand", "licht"] as const).map((k) => (
            <div className="aus-field" key={k}>
              <label className="aus-label" htmlFor={`ve-preset-${k}`}>{k === "boden" ? "Boden" : k === "wand" ? "Wand und Decke" : "Licht"}</label>
              <select id={`ve-preset-${k}`} className="aus-select" value={e.standard_presets[k] ?? ""} onChange={(ev) => setE((x) => ({ ...x, standard_presets: { ...x.standard_presets, [k]: ev.target.value || null } }))}>
                <option value="">– erstes aktives Preset –</option>
                {presets.filter((p) => p.kategorie === k).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          ))}
        </div>
      </section>

      <section className="aus-card">
        <div className="aus-card-head"><h2 className="aus-card-title">Export und Aufbewahrung</h2><span className="aus-index">05</span></div>
        <div className="aus-field">
          <label className="aus-label" htmlFor="ve-schema">Dateiname</label>
          <input id="ve-schema" className="aus-input is-mono" value={e.dateiname_schema} onChange={(ev) => setE((x) => ({ ...x, dateiname_schema: ev.target.value }))} aria-invalid={fehler("dateiname_schema") ? true : undefined} />
          {fehler("dateiname_schema") ? <p className="aus-field-error">{fehler("dateiname_schema")}</p> : <p className="aus-help">Platzhalter: {"{Kommission}"}, {"{Ansicht}"}, {"{n}"}, {"{Modell}"}, {"{Projekt}"}. Ohne Kommissionsnummer entfällt das Präfix. Endung .png kommt automatisch.</p>}
        </div>
        {zahlFeld("aufbewahrung_tage_zwischenstaende", "Zwischenstände löschen nach", "Nicht freigegebene Versionen. Originale und freigegebene Versionen bleiben immer.", "Tagen")}
        {schalter("mail_bei_fertig", "Mail an den Auftraggeber, wenn alle Ansichten gerechnet sind")}
      </section>

      <div className="aus-actions">
        <button type="submit" className="aus-btn aus-btn-primary" disabled={pending}>{pending ? "Speichert …" : "Speichern"}</button>
      </div>
    </form>
  );
}
