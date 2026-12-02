"use client";

import { useRef, useState } from "react";
import { aendereWunsch, fuegeWunschHinzu, kundenwuenscheVon, loescheWunsch } from "@/lib/abnahme/kundenwunsch";
import { loescheBlob, speichereBlob, thumbId } from "@/lib/abnahme/offline/db";
import { verarbeiteFoto } from "@/lib/abnahme/offline/fotos";
import type { KundenwunschFoto, ProtokollDoc } from "@/lib/abnahme/types";
import { BlobImg } from "./BlobImg";
import { EntprelltInput, EntprelltTextarea } from "../EntprelltFeld";

/**
 * „Nachtrag kundenseitig“: Zusatzwünsche des Kunden während der Abnahme (z. B. andere Schubladeneinsätze).
 * Beschreibung ist Pflicht; Raum, Position und ein Foto sind optional. Das sind keine Mängel und sie zählen nicht
 * in die Mängelstatistik; im PDF stehen sie in einem eigenen Abschnitt.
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
  const [foto, setFoto] = useState<KundenwunschFoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState("");
  const fotoInput = useRef<HTMLInputElement>(null);

  /** Foto komprimiert lokal ablegen (1600 px + Vorschau); der Sync lädt es hoch. */
  async function fotoAblegen(datei: File): Promise<KundenwunschFoto> {
    const k = await verarbeiteFoto(datei);
    const id = crypto.randomUUID();
    await speichereBlob({ id, docId: doc.id, art: "foto", mime: "image/jpeg", blob: k.blob, hochgeladen: false });
    await speichereBlob({ id: thumbId(id), docId: doc.id, art: "thumb", mime: "image/jpeg", blob: k.thumb, hochgeladen: false });
    return { id, path: null, breite: k.breite, hoehe: k.hoehe, aufgenommenAt: new Date().toISOString() };
  }
  const fotoWeg = (id: string | null) => {
    if (!id) return;
    void loescheBlob(id);
    void loescheBlob(thumbId(id));
  };

  async function neuesFoto(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    setBusy(true);
    setFehler("");
    try {
      if (foto) fotoWeg(foto.id);
      setFoto(await fotoAblegen(f));
    } catch {
      setFehler("Das Foto konnte nicht verarbeitet werden.");
    } finally {
      setBusy(false);
      if (fotoInput.current) fotoInput.current.value = "";
    }
  }

  function hinzufuegen() {
    setFehler("");
    try {
      const n = fuegeWunschHinzu(doc, { text, raumId: raumId || null, position, foto });
      onAendere(() => n);
      setText("");
      setRaumId("");
      setPosition("");
      setFoto(null);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Nicht möglich.");
    }
  }

  function aendere(id: string, patch: Partial<{ text: string; raumId: string | null; position: string; foto: KundenwunschFoto | null }>) {
    const w = liste.find((x) => x.id === id);
    if (!w) return;
    const e = { text: patch.text ?? w.text, raumId: patch.raumId === undefined ? w.raumId : patch.raumId, position: patch.position ?? w.position, foto: patch.foto === undefined ? w.foto : patch.foto };
    if (!e.text.trim()) return; // leere Beschreibung nie speichern (Pflichtfeld)
    onAendere((d) => {
      try {
        const r = aendereWunsch(d, id, e);
        if (r.entferntesFoto) fotoWeg(r.entferntesFoto);
        return r.doc;
      } catch {
        return d;
      }
    });
  }

  async function fotoErsetzen(id: string, files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    try {
      aendere(id, { foto: await fotoAblegen(f) });
    } catch {
      setFehler("Das Foto konnte nicht verarbeitet werden.");
    }
  }

  function loeschen(id: string) {
    const w = liste.find((x) => x.id === id);
    if (!w || !window.confirm(`Eintrag „${w.text.slice(0, 60)}“ löschen?`)) return;
    onAendere((d) => {
      const r = loescheWunsch(d, id);
      fotoWeg(r.entferntesFoto);
      return r.doc;
    });
  }

  const raumOptionen = doc.raeume.map((r) => <option key={r.id} value={r.id}>{r.etage ? `${r.etage} · ` : ""}{r.name}</option>);

  return (
    <section className="abn-wuensche">
      <h2 className="aus-h2">Nachtrag kundenseitig ({liste.length})</h2>
      <p className="aus-muted">Zusatzwünsche des Kunden während der Abnahme. Das sind keine Mängel und sie erscheinen in einem eigenen Abschnitt im PDF.</p>

      {liste.map((w) => (
        <div className="aus-card abn-wunsch" key={w.id}>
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
          <div className="abn-wunsch-foto">
            {w.foto && <BlobImg id={w.foto.id} alt="Foto zum Wunsch" className="abn-foto" />}
            {!gesperrt && (
              <>
                <label className="aus-btn aus-btn-secondary aus-btn-sm">
                  {w.foto ? "Foto ersetzen" : "Foto aufnehmen"}
                  <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void fotoErsetzen(w.id, e.target.files); e.target.value = ""; }} />
                </label>
                {w.foto && <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => aendere(w.id, { foto: null })}>Foto entfernen</button>}
                <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm abn-pos-loeschen" onClick={() => loeschen(w.id)}>Eintrag löschen</button>
              </>
            )}
          </div>
        </div>
      ))}

      {!gesperrt && (
        <div className="aus-card abn-wunsch-neu">
          <h3 className="aus-card-title">Neuer Wunsch</h3>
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
          <div className="abn-wunsch-foto">
            {foto && <BlobImg id={foto.id} alt="Neues Foto" className="abn-foto" />}
            <button type="button" className="aus-btn aus-btn-secondary aus-btn-sm" disabled={busy} onClick={() => fotoInput.current?.click()}>{busy ? "wird verarbeitet …" : foto ? "Foto ersetzen" : "Foto aufnehmen (optional)"}</button>
            {foto && <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => { fotoWeg(foto.id); setFoto(null); }}>Foto entfernen</button>}
            <input ref={fotoInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void neuesFoto(e.target.files)} />
          </div>
          {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
          <div className="aus-actions">
            <button type="button" className="aus-btn aus-btn-primary" disabled={!text.trim() || busy} onClick={hinzufuegen}>Wunsch hinzufügen</button>
          </div>
        </div>
      )}
      {gesperrt && liste.length === 0 && <p className="aus-muted">Keine Kundenwünsche erfasst.</p>}
      <div className="aus-actions">
        <button type="button" className="aus-btn aus-btn-secondary aus-btn-lg" onClick={onZurueck}>← Übersicht</button>
      </div>
    </section>
  );
}
