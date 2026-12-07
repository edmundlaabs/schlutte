"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendeZuweisungErneutAction, weiseProtokollZuAction } from "@/app/(app)/abnahme/actions";
import { useWarteAnzeige } from "@/components/ui/useWarteAnzeige";
import { NOTIZ_MAX } from "@/lib/abnahme/zuweisung-mail";
import type { ZielMitarbeiter } from "@/lib/abnahme/zuweisung";

type Meldung = { text: string; art: "ok" | "hinweis" | "fehler" };

const zusatz = (m: ZielMitarbeiter) => [!m.email && "keine E-Mail", !m.abnahmeZugriff && "kein Zugriff auf Abnahme"].filter(Boolean).join(", ");
const KLASSE: Record<Meldung["art"], string> = { ok: "is-success", hinweis: "is-warn", fehler: "is-danger" };

/**
 * 1.17.0: „Zuweisen“ auf der Protokoll-Detailseite (nur nicht abgeschlossene Protokolle). Wer zugewiesen wird, bekommt
 * eine Mail mit Link – außer man weist sich selbst zu. „Benachrichtigung erneut senden“ geht an den aktuell
 * zugewiesenen Mitarbeiter (nicht sichtbar, wenn man selbst zugewiesen ist).
 */
export function ProtokollZuweisen({
  id, aktuellId, aktuellName, ichId, mitarbeiter,
}: { id: string; aktuellId: string | null; aktuellName: string; ichId: string | null; mitarbeiter: ZielMitarbeiter[] }) {
  const router = useRouter();
  const [offen, setOffen] = useState(false);
  const [wahl, setWahl] = useState("");
  const [notiz, setNotiz] = useState("");
  const [fehler, setFehler] = useState("");
  const [meldung, setMeldung] = useState<Meldung | null>(null);
  const [pending, start] = useTransition();
  useWarteAnzeige(pending, "Wird gespeichert");

  const gewaehlt = mitarbeiter.find((m) => m.id === wahl);
  const selbst = Boolean(gewaehlt && ichId && gewaehlt.id === ichId);
  const vorab = !gewaehlt || selbst
    ? null
    : !gewaehlt.email
      ? "Keine E-Mail hinterlegt – es wird nur gespeichert, keine Mail."
      : !gewaehlt.abnahmeZugriff
        ? `${gewaehlt.name} hat keinen Zugriff auf Abnahme – Link funktioniert für ihn nicht. Es wird nur gespeichert, keine Mail.`
        : `${gewaehlt.name} bekommt eine Mail mit Link zum Protokoll.`;
  const aktuell = mitarbeiter.find((m) => m.id === aktuellId);
  const erneutMoeglich = Boolean(aktuellId && aktuellId !== ichId);

  function zuweisen() {
    if (!wahl) return;
    setFehler("");
    start(async () => {
      const r = await weiseProtokollZuAction(id, wahl, notiz);
      if (r.ok) {
        setMeldung({ text: r.data.meldung, art: r.data.art });
        setOffen(false);
        setWahl("");
        setNotiz("");
        router.refresh();
      } else setFehler(r.error);
    });
  }

  function erneut() {
    setFehler("");
    setMeldung(null);
    start(async () => {
      const r = await sendeZuweisungErneutAction(id);
      if (r.ok) setMeldung({ text: r.data.meldung.replace(/^Gespeichert, /, "").replace(/^./, (c) => c.toUpperCase()), art: r.data.art });
      else setMeldung({ text: r.error, art: "fehler" });
      router.refresh();
    });
  }

  return (
    <div className="abn-zuweisen">
      {!offen && (
        <span className="abn-vorlage-zeile">
          <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => { setOffen(true); setMeldung(null); }}>
            Zuweisen
          </button>
          {erneutMoeglich && (
            <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" disabled={pending} onClick={erneut}
              title={aktuell && !aktuell.email ? "Keine E-Mail hinterlegt" : undefined}>
              Benachrichtigung erneut senden
            </button>
          )}
        </span>
      )}
      {offen && (
        <div className="abn-zuweisen-form" role="group" aria-label="Protokoll zuweisen">
          <label className="aus-field">
            <span className="aus-label">Zuweisen an</span>
            <select className="aus-select" value={wahl} onChange={(e) => setWahl(e.target.value)} aria-label={`Mitarbeiter (aktuell ${aktuellName || "keiner"})`}>
              <option value="">Mitarbeiter wählen …</option>
              {mitarbeiter.map((m) => {
                const z = zusatz(m);
                return <option key={m.id} value={m.id}>{m.name}{m.id === ichId ? " (ich)" : ""}{z ? ` (${z})` : ""}</option>;
              })}
            </select>
          </label>
          {vorab && <p className={`abn-zuweisen-vorab${gewaehlt?.email && gewaehlt.abnahmeZugriff ? "" : " is-warn"}`}>{vorab}</p>}
          {selbst && <p className="abn-zuweisen-vorab">Du weist dich selbst zu – es wird nur gespeichert.</p>}
          <label className="aus-field">
            <span className="aus-label">Notiz (optional, steht in der Mail)</span>
            <textarea className="aus-textarea abn-zuweisen-notiz" value={notiz} maxLength={NOTIZ_MAX} rows={3}
              onChange={(e) => setNotiz(e.target.value)} placeholder="z. B. Bitte Positionen im OG noch prüfen" />
            <span className="abn-zuweisen-zaehler">{notiz.length} / {NOTIZ_MAX}</span>
          </label>
          <span className="abn-vorlage-zeile">
            <button type="button" className="aus-btn aus-btn-primary aus-btn-sm" disabled={pending || !wahl} onClick={zuweisen}>Zuweisen</button>
            <button type="button" className="aus-btn aus-btn-quiet aus-btn-sm" onClick={() => { setOffen(false); setFehler(""); }}>Abbrechen</button>
          </span>
          {fehler && <span className="aus-field-error" role="alert">{fehler}</span>}
        </div>
      )}
      {meldung && (
        <div className={`aus-note ${KLASSE[meldung.art]} abn-zuweisen-meldung`} role={meldung.art === "fehler" ? "alert" : "status"}>
          <div className="aus-note-body"><p>{meldung.text}</p></div>
        </div>
      )}
    </div>
  );
}
