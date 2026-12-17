"use client";

import { useEffect, useState } from "react";
import { BlobImg } from "./BlobImg";
import { OrdnerSymbol, ORDNER_LABEL, useFotoEingabe } from "./useFotoEingabe";
import { fotoFehlerAnzeige } from "@/lib/abnahme/foto-eingabe";
import type { MangelArt } from "@/lib/abnahme/logic";
import type { Foto, Mangel, Verantwortlich } from "@/lib/abnahme/types";

export type NeuesFoto = { id: string; blob: Blob; breite: number; hoehe: number; url: string; thumb?: Blob; original?: Blob };

/** Mangel erfassen/bearbeiten: Bemerkung (Pflicht), Fotos (Kamera oder aus Ordner, lokal komprimiert), Frist (optional). */
export function MangelDialog({
  titel,
  art = "mangel",
  mangel,
  fotos,
  onSave,
  onCancel,
  komprimiere,
}: {
  titel: string;
  /** „fehlt“: Bemerkung optional, sonst wie ein Mangel (Fotos, Frist). */
  art?: MangelArt;
  mangel: Mangel | null;
  fotos: Foto[];
  onSave: (r: { text: string; frist: string; verantwortlich: Verantwortlich | null; verantwortlichFirma: string; neueFotos: NeuesFoto[]; entfernteFotoIds: string[] }) => void;
  onCancel: () => void;
  komprimiere: (file: File) => Promise<{ blob: Blob; breite: number; hoehe: number; thumb?: Blob; original?: Blob }>;
}) {
  const fehlt = art === "fehlt";
  const [text, setText] = useState(mangel?.text ?? "");
  const [frist, setFrist] = useState(mangel?.frist ?? "");
  const [verantwortlich, setVerantwortlich] = useState<Verantwortlich | "">(mangel?.verantwortlich ?? "");
  const [firma, setFirma] = useState(mangel?.verantwortlichFirma ?? "");
  const [neue, setNeue] = useState<NeuesFoto[]>([]);
  const [entfernt, setEntfernt] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState("");
  // Sichtbarer Bereich (ohne Bildschirmtastatur): Der Dialog füllt genau diesen Bereich aus, die Eingabefelder wachsen mit.
  const [vv, setVv] = useState<{ h: number; top: number } | null>(null);
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const lesen = () => setVv({ h: v.height, top: v.offsetTop });
    lesen();
    v.addEventListener("resize", lesen);
    v.addEventListener("scroll", lesen);
    return () => {
      v.removeEventListener("resize", lesen);
      v.removeEventListener("scroll", lesen);
    };
  }, []);
  const tastatur = vv !== null && vv.h < window.innerHeight * 0.8;
  /** Kamera und Ordner laufen durch dieselbe Verarbeitung; je Datei einzeln, ein unlesbares Foto hält die übrigen nicht auf. */
  async function dateien(list: File[]) {
    if (!list.length) return;
    setBusy(true);
    setFehler("");
    const add: NeuesFoto[] = [];
    const fehlerListe: string[] = [];
    try {
      for (const f of list) {
        try {
          const k = await komprimiere(f);
          add.push({ id: crypto.randomUUID(), ...k, url: URL.createObjectURL(k.blob) });
        } catch (e) {
          fehlerListe.push(fotoFehlerAnzeige(e));
        }
      }
      if (add.length) setNeue((n) => [...n, ...add]);
      if (fehlerListe.length) setFehler(fehlerListe.join(" "));
    } finally {
      setBusy(false);
    }
  }
  const eingabe = useFotoEingabe((d) => void dateien(d));

  const sichtbareAlte = fotos.filter((f) => !entfernt.includes(f.id));
  const anzahl = sichtbareAlte.length + neue.length;

  return (
    <div
      className={`abn-modal abn-mangel-modal${tastatur ? " is-tastatur" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={fehlt ? "Fehlt" : "Mangel"}
      style={vv ? { height: vv.h, top: vv.top, bottom: "auto" } : undefined}
    >
      {eingabe.eingaben}
      <div className="abn-modal-card abn-mangel-card">
        <div className="abn-mangel-kopf">
          <h2 className="abn-mangel-titel">{fehlt ? "Fehlt" : "Mangel"} · {titel}</h2>
          <span className="abn-muted">{fehlt ? "Bemerkung optional" : "Bemerkung ist Pflicht"}</span>
        </div>
        <label className="aus-field abn-mangel-text">
          <span className="abn-caps">Bemerkung{fehlt ? "" : <> <span className="aus-req">*</span></>}</span>
          <textarea className="aus-textarea" rows={3} inputMode="text" enterKeyHint="enter" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        </label>

        <div className="abn-fotos-block">
          <div className="abn-fotos-kopf">
            <span className="abn-caps">Fotos</span>
            <span className="abn-muted">{anzahl === 0 ? "noch keine" : `${anzahl} Foto${anzahl > 1 ? "s" : ""}`} · Original bleibt erhalten, Anzeige und PDF auf 1600 px</span>
          </div>
          <div className="abn-fotos-grid">
            {sichtbareAlte.map((f, i) => (
              <figure key={f.id} className="abn-foto-zelle">
                <BlobImg id={f.id} alt={`Foto ${i + 1} zum Mangel`} className="abn-foto" />
                <button type="button" className="abn-foto-weg" aria-label={`Foto ${i + 1} entfernen`} onClick={() => setEntfernt((x) => [...x, f.id])}>×</button>
              </figure>
            ))}
            {neue.map((f, i) => (
              <figure key={f.id} className="abn-foto-zelle">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={`Neues Foto ${i + 1}`} className="abn-foto" />
                <button type="button" className="abn-foto-weg" aria-label={`Neues Foto ${i + 1} entfernen`} onClick={() => setNeue((n) => n.filter((x) => x.id !== f.id))}>×</button>
              </figure>
            ))}
            <button type="button" className="abn-foto-neu" disabled={busy} onClick={eingabe.kamera}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
              {busy ? "wird verarbeitet …" : "Foto aufnehmen"}
            </button>
            <button type="button" className="abn-foto-neu is-ordner" disabled={busy} onClick={eingabe.ordner}>
              <OrdnerSymbol groesse={26} strich={1.5} />
              {ORDNER_LABEL}
            </button>
          </div>
        </div>

        <label className="aus-field abn-frist">
          <span className="abn-caps">Frist zur Behebung (optional)</span>
          <input className="aus-input" type="date" value={frist} onChange={(e) => setFrist(e.target.value)} />
        </label>
        <div className="abn-verantwortlich">
          <label className="aus-field">
            <span className="abn-caps">Verantwortlich</span>
            <select className="aus-select" value={verantwortlich} onChange={(e) => setVerantwortlich(e.target.value as Verantwortlich | "")}>
              <option value="">noch nicht festgelegt</option>
              <option value="intern">intern (wir)</option>
              <option value="extern">extern</option>
            </select>
          </label>
          {verantwortlich === "extern" && (
            <label className="aus-field">
              <span className="abn-caps">Firma / Gewerk (optional)</span>
              <input className="aus-input" value={firma} onChange={(e) => setFirma(e.target.value)} />
            </label>
          )}
        </div>
        {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
        <div className="aus-actions abn-modal-actions">
          <button type="button" className="aus-btn aus-btn-secondary" onClick={onCancel}>Abbrechen</button>
          <button
            type="button"
            className="aus-btn aus-btn-primary"
            disabled={(!fehlt && !text.trim()) || busy}
            onClick={() => onSave({ text: text.trim(), frist, verantwortlich: verantwortlich || null, verantwortlichFirma: firma.trim(), neueFotos: neue, entfernteFotoIds: entfernt })}
          >
            {fehlt ? "Speichern" : "Mangel speichern"}
          </button>
        </div>
      </div>
    </div>
  );
}
