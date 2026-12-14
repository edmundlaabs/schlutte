"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { PresetKategorie, VisuPreset } from "@/lib/visu/presets";
import { useWarteAnzeige } from "@/components/ui/useWarteAnzeige";
import { speicherePresetAction, type PresetErgebnis } from "./actions";

/** Ein Preset anzeigen und bearbeiten (preset = null: neues Preset der Kategorie anlegen). */
export function PresetForm({ preset, kategorie }: { preset: VisuPreset | null; kategorie: PresetKategorie }) {
  const router = useRouter();
  const [offen, setOffen] = useState(false);
  const [werte, setWerte] = useState(() => ({
    name: preset?.name ?? "",
    beschreibung: preset?.beschreibung ?? "",
    prompt_en: preset?.prompt_en ?? "",
    sortierung: String(preset?.sortierung ?? 0),
    aktiv: preset?.aktiv ?? true,
  }));
  const [ergebnis, setErgebnis] = useState<PresetErgebnis | null>(null);
  const [pending, startTransition] = useTransition();
  useWarteAnzeige(pending, "Wird gespeichert");
  const id = preset?.id ?? `neu-${kategorie}`;
  const fehler = (k: string) => ergebnis?.fieldErrors?.[k];

  function absenden(ev: FormEvent) {
    ev.preventDefault();
    startTransition(async () => {
      const res = await speicherePresetAction(preset?.id ?? null, { kategorie, ...werte });
      setErgebnis(res);
      if (res.ok) {
        setOffen(false);
        if (!preset) setWerte({ name: "", beschreibung: "", prompt_en: "", sortierung: "0", aktiv: true });
        router.refresh();
      }
    });
  }

  if (!offen) {
    return (
      <>
        {ergebnis?.ok && <p className="aus-field-ok" role="status">{ergebnis.message}</p>}
        {preset ? (
          <>
            <div className="visu-preset-kopf">
              <span className="visu-preset-name">{preset.name}</span>
              <span className="aus-row">
                <span className="aus-chip is-plain">V{preset.version}</span>
                {!preset.aktiv && <span className="aus-chip is-draft">inaktiv</span>}
                <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => setOffen(true)}>Bearbeiten</button>
              </span>
            </div>
            {preset.beschreibung && <p>{preset.beschreibung}</p>}
            <pre className="visu-prompt">{preset.prompt_en}</pre>
          </>
        ) : (
          <div className="aus-row">
            <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => setOffen(true)}>+ Preset anlegen</button>
          </div>
        )}
      </>
    );
  }

  return (
    <form className="aus-form" onSubmit={absenden} noValidate>
      {ergebnis?.error && <div className="aus-note is-danger" role="alert"><div className="aus-note-body"><p>{ergebnis.error}</p></div></div>}
      <div className="aus-grid visu-grid-2">
        <div className="aus-field">
          <label className="aus-label" htmlFor={`${id}-name`}>Name (deutsch)<span className="aus-req">*</span></label>
          <input id={`${id}-name`} className="aus-input" value={werte.name} onChange={(e) => setWerte((w) => ({ ...w, name: e.target.value }))} aria-invalid={fehler("name") ? true : undefined} />
          {fehler("name") && <p className="aus-field-error">{fehler("name")}</p>}
        </div>
        <div className="aus-field">
          <label className="aus-label" htmlFor={`${id}-sort`}>Sortierung</label>
          <input id={`${id}-sort`} className="aus-input is-amount" inputMode="numeric" value={werte.sortierung} onChange={(e) => setWerte((w) => ({ ...w, sortierung: e.target.value }))} aria-invalid={fehler("sortierung") ? true : undefined} />
          {fehler("sortierung") && <p className="aus-field-error">{fehler("sortierung")}</p>}
        </div>
      </div>
      <div className="aus-field">
        <label className="aus-label" htmlFor={`${id}-beschr`}>Kurzbeschreibung (deutsch)</label>
        <input id={`${id}-beschr`} className="aus-input" value={werte.beschreibung} onChange={(e) => setWerte((w) => ({ ...w, beschreibung: e.target.value }))} aria-invalid={fehler("beschreibung") ? true : undefined} />
        {fehler("beschreibung") && <p className="aus-field-error">{fehler("beschreibung")}</p>}
      </div>
      <div className="aus-field">
        <label className="aus-label" htmlFor={`${id}-prompt`}>Prompt-Text (englisch)<span className="aus-req">*</span></label>
        <textarea id={`${id}-prompt`} className="aus-textarea is-mono" rows={kategorie === "basis" ? 12 : 4} value={werte.prompt_en} onChange={(e) => setWerte((w) => ({ ...w, prompt_en: e.target.value }))} aria-invalid={fehler("prompt_en") ? true : undefined} spellCheck={false} />
        {fehler("prompt_en") ? <p className="aus-field-error">{fehler("prompt_en")}</p> : preset && <p className="aus-help">Änderungen an Name, Beschreibung oder Text legen Version {preset.version + 1} an.</p>}
      </div>
      <label className="aus-check">
        <input type="checkbox" checked={werte.aktiv} onChange={(e) => setWerte((w) => ({ ...w, aktiv: e.target.checked }))} />
        <span>Aktiv (in Projekten wählbar)</span>
      </label>
      <div className="aus-row">
        <button type="submit" className="aus-btn aus-btn-primary aus-btn-sm" disabled={pending}>{pending ? "Speichert …" : "Speichern"}</button>
        <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => { setOffen(false); setErgebnis(null); }}>Abbrechen</button>
      </div>
    </form>
  );
}
