"use client";

import { mitFortschritt } from "@/lib/fortschritt";
import { useEffect, useState } from "react";
import { ladeLokalPdf } from "@/lib/abnahme/pdf/lade";
import { findeUnterschrift, fortschritt, kannAbschliessen, mangelArt, relevantePositionen, setzeUnterschriftZeit } from "@/lib/abnahme/logic";
import { alsDatumZeitEingabe, ausDatumZeitEingabe } from "@/lib/abnahme/datum-eingabe";
import { ladeMitarbeiterLokal } from "@/lib/abnahme/offline/store";
import type { LokalesDokument } from "@/lib/abnahme/offline/db";
import { TEILNEHMER_ROLLEN, type ProtokollDoc, type Teilnehmer } from "@/lib/abnahme/types";
import { abnahmeArtVon, empfaengerListe, hatOffenePunkte, INFO_ADRESSE, mitKundeAlsTeilnehmer, pruefeTeilnehmerEmail, type MitarbeiterKurz } from "@/lib/abnahme/abschluss-daten";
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
  const [mitarbeiter, setMitarbeiter] = useState<MitarbeiterKurz[]>([]);
  const [neuerName, setNeuerName] = useState("");
  const [neueRolle, setNeueRolle] = useState<string>("Sonstige");
  const [neueEmail, setNeueEmail] = useState("");
  const [teilnehmerFehler, setTeilnehmerFehler] = useState("");
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState("");
  const [vorschauPdf, setVorschauPdf] = useState<Blob | null>(null);
  useEffect(() => {
    void ladeMitarbeiterLokal().then(setMitarbeiter);
  }, []);
  // 1.12.0: Kunde als Teilnehmer (Rolle „Kunde“) vorbefüllen – nur solange noch niemand eingetragen ist, damit ein
  // bewusst entfernter Kunde beim nächsten Öffnen nicht zurückkommt.
  const vorbefuellen = !gesperrt && doc.teilnehmer.length === 0 && Boolean(doc.kunde.trim());
  useEffect(() => {
    if (vorbefuellen) onAendere((d) => (d.teilnehmer.length === 0 ? mitKundeAlsTeilnehmer(d) : d));
  }, [vorbefuellen, onAendere]);

  const pruefung = kannAbschliessen(doc);
  const kunde = findeUnterschrift(doc, "schluss_kunde", null);
  const ma = findeUnterschrift(doc, "schluss_mitarbeiter", null);
  const [geoeffnetAm] = useState(() => Date.now());
  // Datum der Abnahme: von Hand angepasst (abnahmeAm, wird beim Abschluss übernommen), sonst Zeitpunkt des Abschlusses.
  const jetzt = new Date(doc.abgeschlossenAt ?? doc.abnahmeAm ?? geoeffnetAm);
  const maxEingabe = alsDatumZeitEingabe(new Date(geoeffnetAm + 24 * 3600 * 1000));
  // Kunde / Abnehmer: aus der Kommission übernommen (doc.kunde), bleibt editierbar.
  const abnehmerName = (doc.abnehmerName ?? "").trim() || doc.kunde;
  // 1.26.3: Vorschlag für die Kunden-Unterschrift ist der Name aus den Kopfdaten (Kunde / Abnehmer), nicht ein früherer Unterzeichner.
  const letzterKunde = abnehmerName.trim() || kunde?.name || [...doc.unterschriften].reverse().find((u) => u.rolle === "Kunde" && u.bezug.startsWith("schluss"))?.name || "";
  /** Zeitpunkt einer vorhandenen Unterschrift anpassen (nur gültige Eingaben). */
  const sigZeit = (bezug: "schluss_kunde" | "schluss_mitarbeiter", wert: string) => {
    const iso = ausDatumZeitEingabe(wert);
    if (iso) onAendere((d) => setzeUnterschriftZeit(d, bezug, null, iso));
  };

  function teilnehmerHinzu(name: string, rolle: string, email: string) {
    const n = name.trim();
    if (!n) return false;
    const f = pruefeTeilnehmerEmail(email);
    if (f) {
      setTeilnehmerFehler(f);
      return false;
    }
    if (doc.teilnehmer.some((t) => t.name.trim().toLowerCase() === n.toLowerCase())) {
      setTeilnehmerFehler(`„${n}“ ist schon eingetragen.`);
      return false;
    }
    setTeilnehmerFehler("");
    const t: Teilnehmer = { name: n, rolle, ...(email.trim() ? { email: email.trim() } : {}) };
    onAendere((d) => ({ ...d, teilnehmer: [...d.teilnehmer, t] }));
    return true;
  }
  function teilnehmerAendern(i: number, neu: Partial<Teilnehmer>) {
    onAendere((d) => ({ ...d, teilnehmer: d.teilnehmer.map((t, k) => (k === i ? { ...t, ...neu } : t)) }));
  }
  const offenePunkte = hatOffenePunkte(doc);
  const art = abnahmeArtVon(doc);
  const empfaenger = empfaengerListe(doc, mitarbeiter);
  const weitere = doc.weitereMitarbeiter ?? [];

  async function vorschau() {
    setBusy(true);
    setFehler("");
    try {
      const bytes = await mitFortschritt("PDF-Vorschau wird erzeugt", async (v) => {
        v.schritt("PDF-Generator wird geladen");
        const { erzeugeProtokollPdfLokal } = await ladeLokalPdf();
        return erzeugeProtokollPdfLokal(doc, v.bereich(5, 100));
      });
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
      await mitFortschritt("Protokoll wird abgeschlossen", (v) => schliesseProtokollAb(doc, onAendere, onAendereEintrag, v));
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
          {gesperrt ? (
            <div className="aus-field">
              <span className="aus-label">Datum / Uhrzeit</span>
              <div className="abn-readonly">{jetzt.toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })}</div>
            </div>
          ) : (
            <label className="aus-field">
              <span className="aus-label">Datum / Uhrzeit der Abnahme</span>
              <input
                className="aus-input"
                type="datetime-local"
                max={maxEingabe}
                value={alsDatumZeitEingabe(jetzt)}
                onChange={(e) => {
                  const iso = ausDatumZeitEingabe(e.target.value);
                  onAendere((d) => ({ ...d, abnahmeAm: iso }));
                }}
              />
              <span className="aus-muted abn-hinweis-klein">{doc.abnahmeAm ? "Angepasst – gilt für PDF, Mail und Listen." : "Ohne Änderung gilt der Zeitpunkt des Abschlusses."}</span>
            </label>
          )}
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
            {weitere.length > 0 && (
              <ul className="abn-chips abn-weitere-ma" aria-label="Weitere Mitarbeiter">
                {weitere.map((m) => (
                  <li key={`${m.employeeId ?? ""}-${m.name}`} className="abn-chip">
                    {m.name}
                    {!gesperrt && (
                      <button type="button" className="abn-chip-weg" aria-label={`${m.name} entfernen`} onClick={() => onAendere((d) => ({ ...d, weitereMitarbeiter: (d.weitereMitarbeiter ?? []).filter((x) => x !== m && !(x.employeeId === m.employeeId && x.name === m.name)) }))}>×</button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!gesperrt && (
              <select
                className="aus-select abn-weitere-ma-add"
                aria-label="Weiteren Mitarbeiter hinzufügen"
                value=""
                onChange={(e) => {
                  const m = mitarbeiter.find((x) => x.id === e.target.value);
                  if (m) onAendere((d) => ((d.weitereMitarbeiter ?? []).some((x) => x.employeeId === m.id) ? d : { ...d, weitereMitarbeiter: [...(d.weitereMitarbeiter ?? []), { employeeId: m.id, name: m.name }] }));
                }}
              >
                <option value="">+ weiterer Mitarbeiter</option>
                {mitarbeiter.filter((m) => m.id !== doc.mitarbeiterId && !weitere.some((x) => x.employeeId === m.id)).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            )}
            <span className="aus-muted abn-hinweis-klein">Weitere Mitarbeiter stehen im Protokoll, unterschreiben aber nicht.</span>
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
          <label className="abn-checkzeile">
            <input type="checkbox" disabled={gesperrt} checked={doc.grabnerordner === true} onChange={(e) => onAendere((d) => ({ ...d, grabnerordner: e.target.checked }))} />
            <span>Grabnerordner übergeben</span>
          </label>
          <fieldset className="abn-art" disabled={gesperrt}>
            <legend className="aus-label">Art</legend>
            {offenePunkte || gesperrt ? (
              <div className="abn-art-wahl" role="radiogroup">
                {(["teilabnahme", "abnahme"] as const).filter((a) => !gesperrt || a === art).map((a) => (
                  <label key={a} className={`abn-art-knopf${art === a ? " is-aktiv" : ""}`}>
                    <input type="radio" name="abnahme-art" value={a} checked={art === a} onChange={() => onAendere((d) => ({ ...d, abnahmeArt: a }))} />
                    {a === "teilabnahme" ? "Teilabnahme" : "Abnahme"}
                  </label>
                ))}
              </div>
            ) : (
              <p className="abn-readonly">Abnahme <span className="aus-muted">(keine offenen Punkte)</span></p>
            )}
            {offenePunkte && !gesperrt && <span className="aus-muted abn-hinweis-klein">Es gibt offene Punkte – deshalb ist Teilabnahme vorausgewählt. Die offenen Punkte stehen in der Mängelliste.</span>}
          </fieldset>
        </div>
      </div>

      <div className="aus-card">
        <h3 className="aus-card-title">Teilnehmer</h3>
        <ul className="abn-teilnehmer">
          {doc.teilnehmer.map((t, i) => (
            <TeilnehmerZeile
              key={`${i}-${t.name}`}
              t={t}
              gesperrt={gesperrt}
              onAendern={(neu) => teilnehmerAendern(i, neu)}
              onEntfernen={() => onAendere((d) => ({ ...d, teilnehmer: d.teilnehmer.filter((_, k) => k !== i) }))}
            />
          ))}
          {doc.teilnehmer.length === 0 && <li className="aus-muted">Noch keine Teilnehmer.</li>}
        </ul>
        {!gesperrt && (
          <div className="abn-teilnehmer-add">
            <input className="aus-input" placeholder="Name" aria-label="Name des Teilnehmers" value={neuerName} onChange={(e) => setNeuerName(e.target.value)} />
            <select className="aus-select" aria-label="Rolle" value={neueRolle} onChange={(e) => setNeueRolle(e.target.value)}>
              {TEILNEHMER_ROLLEN.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <input className="aus-input" type="email" inputMode="email" autoComplete="off" placeholder="E-Mail (optional)" aria-label="E-Mail des Teilnehmers" value={neueEmail} onChange={(e) => setNeueEmail(e.target.value)} />
            <button
              type="button"
              className="aus-btn aus-btn-secondary"
              disabled={!neuerName.trim()}
              onClick={() => {
                if (teilnehmerHinzu(neuerName, neueRolle, neueEmail)) {
                  setNeuerName("");
                  setNeueEmail("");
                }
              }}
            >
              Hinzufügen
            </button>
          </div>
        )}
        {teilnehmerFehler && <p className="aus-field-error" role="alert">{teilnehmerFehler}</p>}
      </div>

      <div className="aus-card abn-empfaenger">
        <h3 className="aus-card-title">{gesperrt ? "Versand an" : "Versand nach dem Abschluss an"}</h3>
        {empfaenger.zeilen.length === 0 ? (
          <p className="aus-muted">Keine Empfänger – das Protokoll wird nicht automatisch verschickt.</p>
        ) : (
          <ul className="abn-empfaenger-liste">
            {empfaenger.zeilen.map((z, i) => (
              <li key={`${z.herkunft}-${z.name}-${i}`} className={z.email ? undefined : "is-ohne"}>
                <span className="abn-empf-name">{z.name}</span>
                <span className="aus-muted abn-empf-herkunft">{z.herkunft}</span>
                <span className={z.email ? "aus-mono abn-empf-mail" : "abn-empf-hinweis"}>{z.email ?? z.hinweis}</span>
              </li>
            ))}
          </ul>
        )}
        <label className="abn-checkzeile">
          <input type="checkbox" disabled={gesperrt} checked={doc.kopieInfo === true} onChange={(e) => onAendere((d) => ({ ...d, kopieInfo: e.target.checked }))} />
          <span>Kopie an {INFO_ADRESSE}</span>
        </label>
        <EmailListe label="Weitere E-Mail-Empfänger" disabled={gesperrt} wert={doc.kundeEmail} onWert={(v) => onAendere((d) => ({ ...d, kundeEmail: v }))} />
        <p className="aus-muted abn-hinweis-klein">Jede Adresse bekommt eine eigene E-Mail mit dem PDF. Doppelte Adressen werden nur einmal angeschrieben.</p>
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
          {kunde ? <span className="abn-sig-ok"><BlobImg id={kunde.id} alt="Unterschrift Kunde" className="abn-sig-img" /> {kunde.name}</span> : <span className="aus-muted">fehlt{letzterKunde ? ` · ${letzterKunde}` : ""}</span>}
          {kunde && !gesperrt && (
            <input className="aus-input abn-sig-zeit" type="datetime-local" aria-label="Datum der Unterschrift Kunde / Abnehmer" max={maxEingabe}
              value={alsDatumZeitEingabe(kunde.zeitpunkt)} onChange={(e) => sigZeit("schluss_kunde", e.target.value)} />
          )}
          {!gesperrt && <button type="button" className="aus-btn aus-btn-secondary" onClick={() => onSign("schluss_kunde", "Unterschrift Kunde / Abnehmer", "Kunde", letzterKunde)}>{kunde ? "Neu" : "Unterschreiben"}</button>}
        </div>
        <div className="abn-sig-zeile">
          <strong>Mitarbeiter</strong>
          {ma ? <span className="abn-sig-ok"><BlobImg id={ma.id} alt="Unterschrift Mitarbeiter" className="abn-sig-img" /> {ma.name}</span> : <span className="aus-muted">fehlt{doc.mitarbeiterName ? ` · ${doc.mitarbeiterName}` : ""}</span>}
          {ma && !gesperrt && (
            <input className="aus-input abn-sig-zeit" type="datetime-local" aria-label="Datum der Unterschrift Mitarbeiter" max={maxEingabe}
              value={alsDatumZeitEingabe(ma.zeitpunkt)} onChange={(e) => sigZeit("schluss_mitarbeiter", e.target.value)} />
          )}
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

/** Ein Teilnehmer: Rolle und E-Mail direkt änderbar (E-Mail wird geprüft, ungültige Eingabe nicht übernommen). */
function TeilnehmerZeile({ t, gesperrt, onAendern, onEntfernen }: { t: Teilnehmer; gesperrt: boolean; onAendern: (neu: Partial<Teilnehmer>) => void; onEntfernen: () => void }) {
  const [email, setEmail] = useState(t.email ?? "");
  const fehler = pruefeTeilnehmerEmail(email);
  const rollen: string[] = [...TEILNEHMER_ROLLEN];
  if (t.rolle && !rollen.includes(t.rolle)) rollen.push(t.rolle);
  if (gesperrt) {
    return (
      <li className="abn-tn">
        <span className="abn-tn-name">{t.name}</span>
        {t.rolle && <span className="aus-muted"> · {t.rolle}</span>}
        {t.email && <span className="aus-mono abn-empf-mail">{t.email}</span>}
      </li>
    );
  }
  return (
    <li className="abn-tn">
      <span className="abn-tn-name">{t.name}</span>
      <select className="aus-select" aria-label={`Rolle von ${t.name}`} value={t.rolle ?? ""} onChange={(e) => onAendern({ rolle: e.target.value || undefined })}>
        {!t.rolle && <option value="">— Rolle —</option>}
        {rollen.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      <input
        className={`aus-input${fehler ? " is-fehler" : ""}`}
        type="email"
        inputMode="email"
        autoComplete="off"
        placeholder={t.employeeId ? "E-Mail aus Mitarbeiterliste" : "E-Mail (optional)"}
        aria-label={`E-Mail von ${t.name}`}
        aria-invalid={Boolean(fehler)}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        onBlur={() => {
          if (!pruefeTeilnehmerEmail(email)) onAendern({ email: email.trim() || undefined });
        }}
      />
      <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={onEntfernen}>Entfernen</button>
      {fehler && <span className="aus-field-error abn-tn-fehler">{fehler}</span>}
    </li>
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
