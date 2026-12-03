"use client";

import { useRef, useState } from "react";
import { aendereWunsch, entferneWunschFoto, fuegeWunschFotosHinzu, fuegeWunschHinzu, kundenwuenscheVon, loescheWunsch, naechsteNtNr, ntLabel, wunschFotosVon } from "@/lib/abnahme/kundenwunsch";
import { loescheBlob, originalId, thumbId } from "@/lib/abnahme/offline/db";
import { speichereFotoBlobs, verarbeiteFoto } from "@/lib/abnahme/offline/fotos";
import type { KundenwunschFoto, ProtokollDoc } from "@/lib/abnahme/types";
import { BlobImg } from "./BlobImg";
import { KameraOverlay } from "./KameraOverlay";
import { EntprelltInput, EntprelltTextarea } from "../EntprelltFeld";

/**
 * Nachträge (Kundenwünsche): Zusatzwünsche des Kunden während der Abnahme (z. B. andere Schubladeneinsätze).
 * Beschreibung ist Pflicht; Raum, Position und Fotos sind optional. Keine Mängel, nicht in der Mängelstatistik; im PDF und
 * auf dem Online-Link als Abschnitt „Nachträge“ mit fester Nummer NT<n>. Offline ist die Nummer vorläufig, der Sync bestätigt sie.
 */
export function WunschListe({
  doc, gesperrt, onAendere, onZurueck,
}: {
  doc: ProtokollDoc;
  gesperrt: boolean;
  onAendere: (fn: (d: ProtokollDoc) => ProtokollDoc) => void;
  onZurueck: () => void;
}) {
  const liste = kundenwuenscheVon(doc);
  const [text, setText] = useState("");
  const [raumId, setRaumId] = useState("");
  const [position, setPosition] = useState("");
  const [fotos, setFotos] = useState<KundenwunschFoto[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [fehler, setFehler] = useState("");

  /** Fotos komprimiert lokal ablegen (1600 px, Vorschau, Original – wie in der Begehung); der Sync lädt sie hoch. */
  async function fotosAblegen(dateien: File[]): Promise<KundenwunschFoto[]> {
    const out: KundenwunschFoto[] = [];
    for (const datei of dateien) {
      const k = await verarbeiteFoto(datei);
      const id = crypto.randomUUID();
      await speichereFotoBlobs(doc.id, id, k);
      out.push({ id, path: null, breite: k.breite, hoehe: k.hoehe, aufgenommenAt: new Date().toISOString() });
    }
    return out;
  }
  const fotoWeg = (id: string | null) => {
    if (!id) return;
    void loescheBlob(id);
    void loescheBlob(thumbId(id));
    void loescheBlob(originalId(id));
  };

  async function mitFotos(ziel: string, dateien: File[], fertig: (f: KundenwunschFoto[]) => void) {
    if (!dateien.length) return;
    setBusy(ziel);
    setFehler("");
    try {
      fertig(await fotosAblegen(dateien));
    } catch {
      setFehler("Ein Foto konnte nicht verarbeitet werden.");
    } finally {
      setBusy(null);
    }
  }

  function hinzufuegen() {
    setFehler("");
    try {
      const n = fuegeWunschHinzu(doc, { text, raumId: raumId || null, position, fotos });
      onAendere(() => n);
      setText("");
      setRaumId("");
      setPosition("");
      setFotos([]);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Nicht möglich.");
    }
  }

  function aendere(id: string, patch: Partial<{ text: string; raumId: string | null; position: string }>) {
    const w = liste.find((x) => x.id === id);
    if (!w) return;
    const e = { text: patch.text ?? w.text, raumId: patch.raumId === undefined ? w.raumId : patch.raumId, position: patch.position ?? w.position };
    if (!e.text.trim()) return; // leere Beschreibung nie speichern (Pflichtfeld)
    onAendere((d) => {
      try {
        return aendereWunsch(d, id, e).doc;
      } catch {
        return d;
      }
    });
  }

  function fotoEntfernen(id: string, fotoId: string) {
    onAendere((d) => {
      const r = entferneWunschFoto(d, id, fotoId);
      fotoWeg(r.entferntesFoto);
      return r.doc;
    });
  }

  function loeschen(id: string) {
    const w = liste.find((x) => x.id === id);
    if (!w || !window.confirm(`${ntLabel(w) ? `${ntLabel(w)} ` : ""}„${w.text.slice(0, 60)}“ löschen? Die Nummer wird nicht neu vergeben.`)) return;
    onAendere((d) => {
      const r = loescheWunsch(d, id);
      r.entfernteFotos.forEach(fotoWeg);
      return r.doc;
    });
  }

  const raumOptionen = doc.raeume.map((r) => <option key={r.id} value={r.id}>{r.etage ? `${r.etage} · ` : ""}{r.name}</option>);

  return (
    <section className="abn-wuensche">
      <h2 className="aus-h2">Nachträge ({liste.length})</h2>
      <p className="aus-muted">Zusatzwünsche des Kunden während der Abnahme. Keine Mängel; sie erscheinen im PDF und im Online-Link im Abschnitt „Nachträge“ (Nummer, Beschreibung, Raum/Position, Fotos).</p>

      {liste.map((w) => (
        <div className="aus-card abn-wunsch" key={w.id}>
          <div className="abn-wunsch-kopf">
            <strong className="abn-nt-nr">{ntLabel(w) || "NT –"}</strong>
            {w.nrVorlaeufig && <span className="abn-muted" title="Offline vergeben. Der Server bestätigt die Nummer beim nächsten Sync.">vorläufig</span>}
          </div>
          <label className="aus-field">
            <span className="aus-label">Beschreibung</span>
            <EntprelltTextarea className="aus-textarea" rows={2} disabled={gesperrt} wert={w.text} onWert={(v) => aendere(w.id, { text: v })} />
          </label>
          <div className="abn-wunsch-felder">
            <label className="aus-field">
              <span className="aus-label">Raum (optional)</span>
              <select className="aus-select" disabled={gesperrt} value={w.raumId ?? ""} onChange={(e) => aendere(w.id, { raumId: e.target.value || null })}>
                <option value="">kein Raum</option>
                {raumOptionen}
              </select>
            </label>
            <label className="aus-field">
              <span className="aus-label">Position / Stelle (optional)</span>
              <EntprelltInput className="aus-input" disabled={gesperrt} wert={w.position} onWert={(v) => aendere(w.id, { position: v })} />
            </label>
          </div>
          <div className="abn-fotos-grid">
            {wunschFotosVon(w).map((f, i) => (
              <figure key={f.id} className="abn-foto-zelle">
                <BlobImg id={f.id} alt={`Foto ${i + 1} zum Nachtrag`} className="abn-foto" />
                {!gesperrt && <button type="button" className="abn-foto-weg" aria-label={`Foto ${i + 1} entfernen`} onClick={() => fotoEntfernen(w.id, f.id)}>×</button>}
              </figure>
            ))}
          </div>
          {!gesperrt && (
            <div className="abn-wunsch-foto">
              <FotoAuswahl busy={busy === w.id} onDateien={(d) => void mitFotos(w.id, d, (neu) => onAendere((x) => fuegeWunschFotosHinzu(x, w.id, neu)))} />
              <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm abn-pos-loeschen" onClick={() => loeschen(w.id)}>Eintrag löschen</button>
            </div>
          )}
        </div>
      ))}

      {!gesperrt && (
        <div className="aus-card abn-wunsch-neu">
          <h3 className="aus-card-title">Neuer Nachtrag <span className="abn-muted">· wird NT{naechsteNtNr(doc)}</span></h3>
          <label className="aus-field">
            <span className="aus-label">Beschreibung <span className="aus-req">*</span></span>
            <textarea className="aus-textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="abn-wunsch-felder">
            <label className="aus-field">
              <span className="aus-label">Raum (optional)</span>
              <select className="aus-select" value={raumId} onChange={(e) => setRaumId(e.target.value)}>
                <option value="">kein Raum</option>
                {raumOptionen}
              </select>
            </label>
            <label className="aus-field">
              <span className="aus-label">Position / Stelle (optional)</span>
              <input className="aus-input" value={position} onChange={(e) => setPosition(e.target.value)} />
            </label>
          </div>
          {fotos.length > 0 && (
            <div className="abn-fotos-grid">
              {fotos.map((f, i) => (
                <figure key={f.id} className="abn-foto-zelle">
                  <BlobImg id={f.id} alt={`Neues Foto ${i + 1}`} className="abn-foto" />
                  <button type="button" className="abn-foto-weg" aria-label={`Neues Foto ${i + 1} entfernen`} onClick={() => { fotoWeg(f.id); setFotos((x) => x.filter((y) => y.id !== f.id)); }}>×</button>
                </figure>
              ))}
            </div>
          )}
          <div className="abn-wunsch-foto">
            <FotoAuswahl busy={busy === "neu"} optional onDateien={(d) => void mitFotos("neu", d, (neu) => setFotos((x) => [...x, ...neu]))} />
          </div>
          {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
          <div className="aus-actions">
            <button type="button" className="aus-btn aus-btn-primary" disabled={!text.trim() || busy !== null} onClick={hinzufuegen}>Nachtrag hinzufügen</button>
          </div>
        </div>
      )}
      {gesperrt && liste.length === 0 && <p className="aus-muted">Keine Nachträge erfasst.</p>}
      <div className="aus-actions">
        <button type="button" className="aus-btn aus-btn-secondary aus-btn-lg" onClick={onZurueck}>← Übersicht</button>
      </div>
    </section>
  );
}

/** Kamera (eigene Kameraansicht, mehrere Aufnahmen) und Dateiauswahl (mehrere Dateien). Auf oberster Ebene definiert (kein Remount). */
function FotoAuswahl({ busy, optional, onDateien }: { busy: boolean; optional?: boolean; onDateien: (d: File[]) => void }) {
  const [kamera, setKamera] = useState(false);
  const kameraFallback = useRef<HTMLInputElement>(null);
  const datei = useRef<HTMLInputElement>(null);
  const aus = (e: React.ChangeEvent<HTMLInputElement>) => {
    const d = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (d.length) onDateien(d);
  };
  return (
    <>
      <button type="button" className="aus-btn aus-btn-secondary aus-btn-sm" disabled={busy} onClick={() => setKamera(true)}>
        {busy ? "wird verarbeitet …" : `Foto aufnehmen${optional ? " (optional)" : ""}`}
      </button>
      <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" disabled={busy} onClick={() => datei.current?.click()}>Datei wählen</button>
      <input ref={kameraFallback} type="file" accept="image/*" capture="environment" multiple hidden onChange={aus} />
      <input ref={datei} type="file" accept="image/*" multiple hidden onChange={aus} />
      {kamera && (
        <KameraOverlay
          onFertig={(d) => { setKamera(false); onDateien(d); }}
          onAbbrechen={() => setKamera(false)}
          onFallback={() => { setKamera(false); kameraFallback.current?.click(); }}
        />
      )}
    </>
  );
}
