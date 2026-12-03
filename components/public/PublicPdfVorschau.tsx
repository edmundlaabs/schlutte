"use client";

import { useState } from "react";
import { PdfVorschau, PDF_TEXTE_DE, PDF_TEXTE_EN } from "@/components/abnahme/PdfVorschau";
import { leseMitFortschritt, starteVorgang } from "@/lib/fortschritt";

/**
 * Online-Link für Kunden: PDF direkt auf der Seite ansehen, zusätzlich zum Download. Lädt nur das ohnehin verlinkte PDF
 * (/p/<token>/pdf?inline=1, gleiche Token-Prüfung und Rate-Limit wie der Download), keine weiteren Daten.
 */
export function PublicPdfVorschau({ token, sprache, knopf, dateiname }: { token: string; sprache: "de" | "en"; knopf: string; dateiname: string }) {
  const [offen, setOffen] = useState(false);
  const [daten, setDaten] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState(false);
  const texte = sprache === "en" ? PDF_TEXTE_EN : PDF_TEXTE_DE;

  async function oeffnen() {
    setOffen(true);
    if (daten) return;
    setBusy(true);
    setFehler(false);
    const en = sprache === "en";
    const v = starteVorgang(en ? "Loading PDF" : "PDF wird geladen", { dauerMs: 4000 });
    try {
      const r = await fetch(`/p/${token}/pdf?inline=1`, { cache: "no-store", referrerPolicy: "no-referrer" });
      if (!r.ok) throw new Error(String(r.status));
      setDaten(await leseMitFortschritt(r, v, (a, b) => (en ? `${a} of ${b} MB` : `${a} von ${b} MB`)));
      v.fertig();
    } catch {
      v.fehler();
      setFehler(true);
      setOffen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="pub-btn pub-btn-zweit" onClick={oeffnen} disabled={busy}>{knopf}</button>
      {fehler && <span className="pub-meta" role="alert">{texte.fehler}</span>}
      {offen && (
        <PdfVorschau
          daten={daten}
          dateiname={dateiname}
          texte={texte}
          onDownload={() => { window.location.href = `/p/${token}/pdf`; }}
          onClose={() => setOffen(false)}
        />
      )}
    </>
  );
}
