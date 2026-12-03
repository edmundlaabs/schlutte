"use client";

import Link from "next/link";
import { useState } from "react";
import { loescheNachtragZeitAction, setzeNachtragErledigtAction, speichereNachtragZeitAction, uebernehmeNachtraegeAction } from "@/app/(app)/abnahme/actions";
import { formatStunden, parseStunden, summeJeMitarbeiter, summeStunden, zeitenZu, type NachtragZeit } from "@/lib/abnahme/nachtraege";
import { nachtragslisteDateiname } from "@/lib/abnahme/filename";
import { teileOderLadeHerunter } from "@/lib/abnahme/offline/download";
import { PdfVorschau } from "./PdfVorschau";
import { PdfKnopf } from "./PdfKnopf";
import { EntprelltInput } from "./EntprelltFeld";
import { starteVorgang } from "@/lib/fortschritt";

export type NachtragAnzeige = { id: string; nr?: string; text: string; ort: string; fotoUrl: string | null };
type Props = {
  protokollId: string;
  kopf: { kommissionNr: string; kunde: string; titel: string };
  nachtraege: NachtragAnzeige[];
  zeiten: NachtragZeit[];
  erledigt: Record<string, boolean>;
  mitarbeiter: { id: string; name: string }[];
  listeErzeugt: string | null;
  folgeAbnahmen: { id: string; status: string }[];
};

const heute = () => new Date().toISOString().slice(0, 10);
const fontLaden = async (name: string) => {
  const r = await fetch(`/fonts/${name}`);
  if (!r.ok) throw new Error("PDF-Schrift konnte nicht geladen werden.");
  return r.arrayBuffer();
};

/** Nachtragsliste: Kundenwünsche der Abnahme mit Mitarbeitern und Arbeitsstunden (intern), als PDF ablegbar. */
export function NachtragListe(p: Props) {
  const [zeiten, setZeiten] = useState(p.zeiten);
  const [erledigt, setErledigt] = useState(p.erledigt);
  const [fehler, setFehler] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [vorschau, setVorschau] = useState<Blob | null>(null);
  const [erzeugt, setErzeugt] = useState(p.listeErzeugt);

  async function erledigtSetzen(id: string, v: boolean) {
    setFehler("");
    setErledigt((e) => ({ ...e, [id]: v }));
    const r = await setzeNachtragErledigtAction(p.protokollId, id, v);
    if (!r.ok) {
      setErledigt((e) => ({ ...e, [id]: !v }));
      setFehler(r.error);
    }
  }
  async function zeitLoeschen(z: NachtragZeit) {
    if (!window.confirm(`Eintrag ${z.employeeName} (${formatStunden(z.stunden)}) löschen?`)) return;
    const vorher = zeiten;
    setZeiten((l) => l.filter((x) => x.id !== z.id));
    const r = await loescheNachtragZeitAction(p.protokollId, z.id);
    if (!r.ok) {
      setZeiten(vorher);
      setFehler(r.error);
    }
  }
  async function zeitHinzu(wunschId: string, e: { employeeId: string; stunden: string; datum: string; notiz: string }): Promise<boolean> {
    setFehler("");
    const m = p.mitarbeiter.find((x) => x.id === e.employeeId);
    const h = parseStunden(e.stunden);
    if (!m) { setFehler("Bitte einen Mitarbeiter wählen."); return false; }
    if (h === null || h <= 0) { setFehler("Bitte gültige Stunden eingeben (z. B. 1,5)."); return false; }
    const r = await speichereNachtragZeitAction(p.protokollId, wunschId, { employeeId: m.id, employeeName: m.name, stunden: h, datum: e.datum, notiz: e.notiz });
    if (!r.ok) { setFehler(r.error); return false; }
    setZeiten((l) => [...l, { id: r.data.id, wunschId, employeeId: m.id, employeeName: m.name, stunden: h, datum: e.datum || null, notiz: e.notiz.trim() }]);
    return true;
  }

  async function pdfErzeugen() {
    setBusy(true);
    setFehler("");
    setInfo("");
    const v = starteVorgang("Nachtragsliste wird erzeugt", { schritt: "PDF-Generator wird geladen", dauerMs: 5000 });
    try {
      const { erzeugeNachtragslistePdf } = await import("@/lib/abnahme/pdf/nachtragsliste");
      const mitFoto = p.nachtraege.filter((n) => n.fotoUrl).length;
      let fotosGeladen = 0;
      v.melde(5, mitFoto ? `${mitFoto} Fotos werden geladen` : "Liste wird aufgebaut");
      const nachtraege = await Promise.all(
        p.nachtraege.map(async (n) => {
          let foto: { bytes: Uint8Array; mime: string } | null = null;
          if (n.fotoUrl) {
            try {
              const res = await fetch(n.fotoUrl);
              if (res.ok) {
                const b = await res.blob();
                foto = { bytes: new Uint8Array(await b.arrayBuffer()), mime: b.type || "image/jpeg" };
              }
            } catch {
              foto = null; // Foto optional: die Liste entsteht trotzdem
            }
            fotosGeladen++;
            v.melde(5 + (55 * fotosGeladen) / mitFoto, `Foto ${fotosGeladen} von ${mitFoto} geladen`);
          }
          return { nr: n.nr, text: n.text, ort: n.ort, erledigt: Boolean(erledigt[n.id]), foto, zeiten: zeitenZu(zeiten, n.id) };
        })
      );
      v.melde(62, "PDF wird gesetzt");
      await new Promise((r) => setTimeout(r, 0)); // Anzeige zeichnen lassen, bevor pdf-lib rechnet
      const bytes = await erzeugeNachtragslistePdf({ ...p.kopf, erstelltAm: new Date().toLocaleDateString("de-DE"), nachtraege }, fontLaden);
      v.melde(85, "In der Kommission ablegen");
      const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
      const fd = new FormData();
      fd.set("id", p.protokollId);
      fd.set("datei", blob, "nachtragsliste.pdf");
      const res = await fetch("/api/abnahme/nachtragsliste", { method: "POST", body: fd });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Ablegen fehlgeschlagen.");
      setErzeugt(new Date().toISOString());
      setVorschau(blob);
      setInfo("Nachtragsliste erzeugt und in der Kommission abgelegt.");
      v.fertig();
    } catch (e) {
      v.fehler();
      console.error(e);
      setFehler(e instanceof Error ? e.message : "PDF konnte nicht erzeugt werden.");
    } finally {
      setBusy(false);
    }
  }

  async function uebernehmen(zielId: string) {
    if (!window.confirm("Die Nachträge als Kundenwünsche in die 2. Abnahme übernehmen (ohne Fotos und Stunden)?")) return;
    setBusy(true);
    setFehler("");
    const r = await uebernehmeNachtraegeAction(p.protokollId, zielId);
    setBusy(false);
    if (r.ok) setInfo(`${r.data.anzahl} ${r.data.anzahl === 1 ? "Nachtrag" : "Nachträge"} in die 2. Abnahme übernommen.`);
    else setFehler(r.error);
  }

  const dateiname = nachtragslisteDateiname(p.kopf.kommissionNr, p.kopf.kunde, new Date());
  const offeneFolge = p.folgeAbnahmen.filter((f) => f.status !== "abgeschlossen");
  return (
    <section className="abn-nachtraege">
      {p.nachtraege.length === 0 && <div className="aus-card"><p className="aus-muted">In dieser Abnahme wurden keine Nachträge (Kundenwünsche) festgehalten.</p></div>}
      {p.nachtraege.map((n, i) => {
        const liste = zeitenZu(zeiten, n.id);
        return (
          <div className="aus-card abn-nachtrag" key={n.id}>
            <div className="abn-nachtrag-kopf">
              <strong className="aus-mono">{n.nr || `#${i + 1}`}</strong>
              <label className="abn-checkzeile">
                <input type="checkbox" checked={Boolean(erledigt[n.id])} onChange={(e) => void erledigtSetzen(n.id, e.target.checked)} />
                <span>erledigt</span>
              </label>
            </div>
            <p className="abn-nachtrag-text">{n.text}</p>
            {n.ort && <p className="aus-muted">{n.ort}</p>}
            {n.fotoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={n.fotoUrl} alt={`Foto zu Nachtrag ${i + 1}`} className="abn-nachtrag-foto" loading="lazy" />
            )}
            <ul className="abn-nachtrag-zeiten">
              {liste.map((z) => (
                <li key={z.id}>
                  <span>{z.employeeName}{z.datum && <span className="aus-muted"> · {z.datum.split("-").reverse().join(".")}</span>}{z.notiz && <span className="aus-muted"> · {z.notiz}</span>}</span>
                  <span className="abn-nachtrag-std">{formatStunden(z.stunden)}</span>
                  <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => void zeitLoeschen(z)} aria-label={`Eintrag ${z.employeeName} löschen`}>Entfernen</button>
                </li>
              ))}
              {liste.length === 0 && <li className="aus-muted">Noch keine Stunden erfasst.</li>}
            </ul>
            {liste.length > 0 && <p className="abn-nachtrag-summe">Summe {formatStunden(summeStunden(liste))}</p>}
            <ZeitFormular mitarbeiter={p.mitarbeiter} onHinzu={(e) => zeitHinzu(n.id, e)} />
          </div>
        );
      })}

      {zeiten.length > 0 && (
        <div className="aus-card">
          <h3 className="aus-card-title">Gesamt je Mitarbeiter</h3>
          <ul className="abn-nachtrag-zeiten">
            {summeJeMitarbeiter(zeiten).map((m) => <li key={m.name}><span>{m.name}</span><span className="abn-nachtrag-std">{formatStunden(m.stunden)}</span></li>)}
          </ul>
          <p className="abn-nachtrag-summe">Gesamt {formatStunden(summeStunden(zeiten))}</p>
        </div>
      )}

      <div className="aus-card">
        {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
        {info && <p role="status">{info}</p>}
        <div className="aus-actions">
          <button type="button" className="aus-btn aus-btn-primary aus-btn-lg" disabled={busy || p.nachtraege.length === 0} onClick={() => void pdfErzeugen()}>
            {busy ? "Bitte warten …" : "Nachtragsliste als PDF erzeugen"}
          </button>
          {erzeugt && <PdfKnopf className="aus-btn aus-btn-secondary" href={`/api/abnahme/nachtragsliste?id=${p.protokollId}`}>Letzte PDF ansehen / herunterladen</PdfKnopf>}
        </div>
        <p className="aus-muted">Nur intern (Stunden und Abrechnung). Die PDF liegt danach bei der Kommission.</p>
        {offeneFolge.map((f) => (
          <div className="aus-actions" key={f.id}>
            <button type="button" className="aus-btn aus-btn-secondary" disabled={busy || p.nachtraege.length === 0} onClick={() => void uebernehmen(f.id)}>In 2. Abnahme übernehmen</button>
            <Link className="aus-btn aus-btn-quiet" href={`/abnahme/protokoll/${f.id}`}>2. Abnahme öffnen</Link>
          </div>
        ))}
      </div>

      {vorschau && <PdfVorschau daten={vorschau} dateiname={dateiname} onDownload={() => teileOderLadeHerunter(vorschau, dateiname)} onClose={() => setVorschau(null)} />}
    </section>
  );
}

function ZeitFormular({ mitarbeiter, onHinzu }: { mitarbeiter: { id: string; name: string }[]; onHinzu: (e: { employeeId: string; stunden: string; datum: string; notiz: string }) => Promise<boolean> }) {
  const [employeeId, setEmployeeId] = useState("");
  const [stunden, setStunden] = useState("");
  const [datum, setDatum] = useState(heute);
  const [notiz, setNotiz] = useState("");
  const [busy, setBusy] = useState(false);
  async function los() {
    setBusy(true);
    const ok = await onHinzu({ employeeId, stunden, datum, notiz });
    setBusy(false);
    if (ok) { setStunden(""); setNotiz(""); }
  }
  return (
    <div className="abn-zeitform">
      <select className="aus-select" aria-label="Mitarbeiter" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
        <option value="">Mitarbeiter wählen …</option>
        {mitarbeiter.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <input className="aus-input" inputMode="decimal" placeholder="Stunden, z. B. 1,5" aria-label="Stunden" value={stunden} onChange={(e) => setStunden(e.target.value)} />
      <input className="aus-input" type="date" aria-label="Datum" value={datum} onChange={(e) => setDatum(e.target.value)} />
      <EntprelltInput className="aus-input" placeholder="Notiz (optional)" aria-label="Notiz" wert={notiz} onWert={setNotiz} />
      <button type="button" className="aus-btn aus-btn-secondary" disabled={busy} onClick={() => void los()}>Stunden hinzufügen</button>
    </div>
  );
}
