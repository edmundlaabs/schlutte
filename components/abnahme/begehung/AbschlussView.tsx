"use client";

import { useEffect, useState } from "react";
import { ladeLokalPdf } from "@/lib/abnahme/pdf/lade";
import { findeUnterschrift, fortschritt, kannAbschliessen, mangelArt, relevantePositionen } from "@/lib/abnahme/logic";
import { ladeMitarbeiterLokal } from "@/lib/abnahme/offline/store";
import type { LokalesDokument } from "@/lib/abnahme/offline/db";
import type { ProtokollDoc } from "@/lib/abnahme/types";
import { BlobImg } from "./BlobImg";
import { EntprelltInput, EntprelltTextarea } from "../EntprelltFeld";
import { EmailListe } from "../EmailListe";
import { schliesseProtokollAb } from "@/lib/abnahme/abschluss";
import { AblageAktionen } from "./AblageAktionen";
import { PdfVorschau } from "../PdfVorschau";
import { abnahmeDateiname } from "@/lib/abnahme/filename";
import { teileOderLadeHerunter } from "@/lib/abnahme/offline/download";

type Abnahme = Extract<LokalesDokument, { typ: "abnahme" }>;

export function AbschlussView({
  eintrag, online, onAendere, onAendereEintrag, onSign, onSpringe,
}: {
  /** Springt in der Begehung zur Position (Raumseite, scrollt zur Karte). */
  onSpringe?: (raumId: string, positionId: string) => void;
  eintrag: Abnahme;
  online: boolean;
  onAendere: (fn: (d: ProtokollDoc) => ProtokollDoc) => void;
  onAendereEintrag: (fn: (e: Abnahme) => Abnahme) => void;
  onSign: (bezug: "schluss_kunde" | "schluss_mitarbeiter", titel: string, rolle: string, name: string) => void;
}) {
  const doc = eintrag.doc;
  const gesperrt = doc.status === "abgeschlossen";
  const [mitarbeiter, setMitarbeiter] = useState<{ id: string; name: string }[]>([]);
  const [neuerName, setNeuerName] = useState("");
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState("");
  const [vorschauPdf, setVorschauPdf] = useState<Blob | null>(null);
  useEffect(() => {
    void ladeMitarbeiterLokal().then(setMitarbeiter);
  }, []);

  const pruefung = kannAbschliessen(doc);
  const kunde = findeUnterschrift(doc, "schluss_kunde", null);
  const ma = findeUnterschrift(doc, "schluss_mitarbeiter", null);
  const [geoeffnetAm] = useState(() => Date.now());
  const jetzt = new Date(doc.abgeschlossenAt ?? geoeffnetAm);
  // Kunde / Abnehmer: aus der Kommission übernommen (doc.kunde), bleibt editierbar.
  const abnehmerName = (doc.abnehmerName ?? "").trim() || doc.kunde;
  const letzterKunde = kunde?.name ?? [...doc.unterschriften].reverse().find((u) => u.rolle === "Kunde" && u.bezug.startsWith("schluss"))?.name ?? abnehmerName;

  function teilnehmerHinzu(name: string, rolle: string, employeeId?: string) {
    const n = name.trim();
    if (!n) return;
    onAendere((d) => (d.teilnehmer.some((t) => t.name === n) ? d : { ...d, teilnehmer: [...d.teilnehmer, { name: n, rolle, employeeId }] }));
  }

  async function vorschau() {
    setBusy(true);
    setFehler("");
    try {
      const { erzeugeProtokollPdfLokal } = await ladeLokalPdf();
      const bytes = await erzeugeProtokollPdfLokal(doc);
      // Vorschau direkt auf der Seite (pdf.js), kein externer PDF-Viewer nötig.
      setVorschauPdf(new Blob([bytes as BlobPart], { type: "application/pdf" }));
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Vorschau fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  }

  async function abschliessen() {
    if (!pruefung.ok) return;
    if (!window.confirm("Protokoll jetzt abschließen? Danach ist es gesperrt (nur noch Nachtrag).")) return;
    setBusy(true);
    setFehler("");
    try {
      await schliesseProtokollAb(doc, onAendere, onAendereEintrag);
    } catch (e) {
      console.error(e);
      setFehler(e instanceof Error ? e.message : "Abschluss fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="abn-abschluss">
      <h2 className="aus-h2">{gesperrt ? "Abgeschlossenes Protokoll" : "Abschluss"}</h2>

      {!gesperrt && !pruefung.ok && (
        <p className="abn-abschluss-gruende" role="status">Noch offen: {pruefung.gruende.join(" · ")}</p>
      )}

      <MaengelKarte doc={doc} onSpringe={gesperrt ? undefined : onSpringe} />

      <div className="aus-card">
        <div className="aus-grid abn-kopf">
          <label className="aus-field">
            <span className="aus-label">Ort <span className="aus-req">*</span></span>
            <EntprelltInput className="aus-input" disabled={gesperrt} wert={doc.ort} onWert={(v) => onAendere((d) => ({ ...d, ort: v }))} />
          </label>
          <div className="aus-field">
            <span className="aus-label">Datum / Uhrzeit</span>
            <div className="abn-readonly">{jetzt.toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })}</div>
          </div>
          <div className="aus-field">
            <span className="aus-label">Durchführender Mitarbeiter</span>
            <select
              className="aus-select"
              aria-label="Durchführender Mitarbeiter"
              disabled={gesperrt}
              value={doc.mitarbeiterId && mitarbeiter.some((m) => m.id === doc.mitarbeiterId) ? doc.mitarbeiterId : "__aktuell"}
              onChange={(e) => {
                const m = mitarbeiter.find((x) => x.id === e.target.value);
                if (m) onAendere((d) => ({ ...d, mitarbeiterId: m.id, mitarbeiterName: m.name }));
              }}
            >
              {!(doc.mitarbeiterId && mitarbeiter.some((m) => m.id === doc.mitarbeiterId)) && (
                <option value="__aktuell">{doc.mitarbeiterName || "— bitte wählen —"}</option>
              )}
              {mitarbeiter.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <label className="aus-field">
            <span className="aus-label">Kunde / Abnehmer (Name) <span className="aus-req">*</span></span>
            <EntprelltInput className="aus-input" disabled={gesperrt} wert={abnehmerName} onWert={(v) => onAendere((d) => ({ ...d, abnehmerName: v }))} />
          </label>
        </div>
        <div className="abn-abschluss-optionen">
          <label className="abn-checkzeile">
            <input type="checkbox" disabled={gesperrt} checked={doc.pflegeanleitung === true} onChange={(e) => onAendere((d) => ({ ...d, pflegeanleitung: e.target.checked }))} />
            <span>Pflegeanleitung übergeben</span>
          </label>
          <EmailListe label="E-Mail-Empfänger (Versand des Protokolls)" disabled={gesperrt} wert={doc.kundeEmail} onWert={(v) => onAendere((d) => ({ ...d, kundeEmail: v }))} />
        </div>
      </div>

      <div className="aus-card">
        <h3 className="aus-card-title">Teilnehmer</h3>
        <ul className="abn-teilnehmer">
          {doc.teilnehmer.map((t) => (
            <li key={t.name}>
              {t.name}{t.rolle && <span className="aus-muted"> · {t.rolle}</span>}
              {!gesperrt && (
                <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => onAendere((d) => ({ ...d, teilnehmer: d.teilnehmer.filter((x) => x.name !== t.name) }))}>Entfernen</button>
              )}
            </li>
          ))}
          {doc.teilnehmer.length === 0 && <li className="aus-muted">Noch keine Teilnehmer.</li>}
        </ul>
        {!gesperrt && (
          <div className="abn-teilnehmer-add">
            <select
              className="aus-select"
              aria-label="Monteur hinzufügen"
              value=""
              onChange={(e) => {
                const m = mitarbeiter.find((x) => x.id === e.target.value);
                if (m) teilnehmerHinzu(m.name, "Monteur", m.id);
              }}
            >
              <option value="">Mitarbeiter hinzufügen …</option>
              {mitarbeiter.filter((m) => m.id !== doc.mitarbeiterId).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <input className="aus-input" placeholder="Name (Kunde, weitere Person)" value={neuerName} onChange={(e) => setNeuerName(e.target.value)} />
            <button type="button" className="aus-btn aus-btn-secondary" disabled={!neuerName.trim()} onClick={() => { teilnehmerHinzu(neuerName, "Kunde / Gast"); setNeuerName(""); }}>Hinzufügen</button>
          </div>
        )}
      </div>

      <div className="aus-card">
        <label className="aus-field">
          <span className="aus-label">Bemerkung zum Gesamtprotokoll</span>
          <EntprelltTextarea className="aus-textarea" rows={4} disabled={gesperrt} wert={doc.bemerkung} onWert={(v) => onAendere((d) => ({ ...d, bemerkung: v }))} />
        </label>
      </div>

      <div className="aus-card">
        <h3 className="aus-card-title">Unterschriften</h3>
        <div className="abn-sig-zeile">
          <strong>Kunde / Abnehmer</strong>
          {kunde ? <span className="abn-sig-ok"><BlobImg id={kunde.id} alt="Unterschrift Kunde" className="abn-sig-img" /> {kunde.name}</span> : <span className="aus-muted">fehlt</span>}
          {!gesperrt && <button type="button" className="aus-btn aus-btn-secondary" onClick={() => onSign("schluss_kunde", "Unterschrift Kunde / Abnehmer", "Kunde", letzterKunde)}>{kunde ? "Neu" : "Unterschreiben"}</button>}
        </div>
        <div className="abn-sig-zeile">
          <strong>Mitarbeiter</strong>
          {ma ? <span className="abn-sig-ok"><BlobImg id={ma.id} alt="Unterschrift Mitarbeiter" className="abn-sig-img" /> {ma.name}</span> : <span className="aus-muted">fehlt</span>}
          {!gesperrt && <button type="button" className="aus-btn aus-btn-secondary" onClick={() => onSign("schluss_mitarbeiter", `Unterschrift Mitarbeiter`, "Mitarbeiter", doc.mitarbeiterName)}>{ma ? "Neu" : "Unterschreiben"}</button>}
        </div>
      </div>

      {!gesperrt && (
        <div className="aus-card">
          {!pruefung.ok && (
            <ul className="aus-field-error">{pruefung.gruende.map((g) => <li key={g}>{g}</li>)}</ul>
          )}
          {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
          <div className="aus-actions">
            <button type="button" className="aus-btn aus-btn-secondary" disabled={busy} onClick={vorschau}>PDF-Vorschau</button>
            <button type="button" className="aus-btn aus-btn-primary aus-btn-lg" disabled={!pruefung.ok || busy} onClick={abschliessen}>
              {busy ? "Wird abgeschlossen …" : "Protokoll abschließen"}
            </button>
          </div>
        </div>
      )}

      {vorschauPdf && (
        <PdfVorschau
          daten={vorschauPdf}
          dateiname={abnahmeDateiname(doc.kommissionNr, doc.kunde, new Date())}
          onDownload={() => teileOderLadeHerunter(vorschauPdf, abnahmeDateiname(doc.kommissionNr, doc.kunde, new Date()))}
          onClose={() => setVorschauPdf(null)}
        />
      )}

      {gesperrt && <AblageAktionen eintrag={eintrag} online={online} onAendereEintrag={onAendereEintrag} />}
    </section>
  );
}

/** „Mängel und offene Punkte“ vor den Unterschriften: nach Raum gruppiert, gleiche Datenquelle wie die PDF-Mängelliste (doc.maengel). */
function MaengelKarte({ doc, onSpringe }: { doc: ProtokollDoc; onSpringe?: (raumId: string, positionId: string) => void }) {
  const eintraege = doc.maengel
    .map((m) => ({ m, pos: doc.positionen.find((p) => p.id === m.positionId) }))
    .filter((e): e is { m: typeof e.m; pos: NonNullable<typeof e.pos> } => Boolean(e.pos));
  const raumIds = Array.from(new Set(eintraege.map((e) => e.pos.raumId)));
  const f = fortschritt(relevantePositionen(doc));
  return (
    <div className="aus-card abn-maengel-karte">
      <h3 className="aus-card-title">Mängel und offene Punkte{eintraege.length > 0 ? ` (${eintraege.length})` : ""}</h3>
      {eintraege.length === 0 && (
        <p className="aus-muted">
          {f.nichtPruefbar > 0
            ? `Keine Mängel. ${f.nichtPruefbar} Position${f.nichtPruefbar === 1 ? " ist" : "en sind"} als „nicht prüfbar“ markiert.`
            : "Keine Mängel – alle Positionen i. O."}
        </p>
      )}
      {raumIds.map((rid) => {
        const raum = doc.raeume.find((r) => r.id === rid);
        return (
          <div key={rid ?? "ohne"} className="abn-maengel-raum">
            <h4 className="abn-maengel-raumtitel">{raum ? `${raum.etage ? `${raum.etage} · ` : ""}${raum.name}` : "Ohne Raum"}</h4>
            <ul className="abn-maengel-liste">
              {eintraege.filter((e) => e.pos.raumId === rid).map(({ m, pos }) => {
                const punkt = m.pruefpunktId ? pos.pruefpunkte.find((k) => k.id === m.pruefpunktId)?.textDe : null;
                const art = mangelArt(doc, m);
                const fotos = doc.fotos.filter((x) => x.mangelId === m.id);
                const inhalt = (
                  <>
                    <span className="abn-maengel-pos"><span className="aus-mono">{pos.nr}</span> {pos.titel}{punkt ? ` – ${punkt}` : ""}</span>
                    <span className="abn-maengel-text"><strong>{art === "fehlt" ? "Fehlt" : "Mangel"}</strong>{m.text.trim() && !(art === "fehlt" && /^(fehlt|missing)$/i.test(m.text.trim())) ? `: ${m.text}` : ""}{m.frist && <span className="aus-muted"> · Frist {m.frist}</span>}</span>
                    {fotos.length > 0 && (
                      <span className="abn-maengel-fotos">{fotos.map((x) => <BlobImg key={x.id} id={x.id} alt="Foto zum Mangel" className="abn-maengel-thumb" />)}</span>
                    )}
                  </>
                );
                return (
                  <li key={m.id}>
                    {onSpringe && pos.raumId ? (
                      <button type="button" className="abn-maengel-eintrag" onClick={() => onSpringe(pos.raumId!, pos.id)}>{inhalt}</button>
                    ) : (
                      <div className="abn-maengel-eintrag">{inhalt}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
