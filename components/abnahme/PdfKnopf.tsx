"use client";

import { useState, type ReactNode } from "react";
import { teileOderLadeHerunter } from "@/lib/abnahme/offline/download";
import { PdfVorschau } from "./PdfVorschau";
import { leseMitFortschritt, starteVorgang } from "@/lib/fortschritt";

/** Dateiname aus „Content-Disposition: …; filename="…"“, sonst der Ersatzname. */
function nameAusAntwort(r: Response, ersatz: string): string {
  const m = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "");
  return m?.[1] || ersatz;
}

/**
 * Knopf für ein abgelegtes PDF (/api/abnahme/…): öffnet IMMER die eigene PDF-Vorschau (Overlay mit Schließen und
 * Herunterladen/Teilen) statt des Browser-/System-Viewers, aus dem man in der App (iPad, Vollbild) nicht mehr
 * zurückkommt. Auch Download-Knöpfe laufen hierüber: das Teilen-Menü braucht einen frischen Tipp, den die Vorschau hat.
 */
export function PdfKnopf({
  href, children, className = "abn-pdf-link", dateiname = "Dokument.pdf",
}: { href: string; children: ReactNode; className?: string; dateiname?: string }) {
  const [offen, setOffen] = useState(false);
  const [pdf, setPdf] = useState<{ blob: Blob; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState("");

  async function oeffnen() {
    setFehler("");
    setOffen(true);
    if (pdf) return;
    setBusy(true);
    const v = starteVorgang("PDF wird geladen", { schritt: "Verbindung zum Server", dauerMs: 4000 });
    try {
      const r = await fetch(`${href}${href.includes("?") ? "&" : "?"}inline=1`, { cache: "no-store" });
      if (!r.ok) {
        const j = (await r.json().catch(() => null)) as { error?: string } | null;
        throw new Error(j?.error || "PDF konnte nicht geladen werden.");
      }
      setPdf({ blob: await leseMitFortschritt(r, v), name: nameAusAntwort(r, dateiname) });
      v.fertig();
    } catch (e) {
      v.fehler();
      setFehler(e instanceof Error ? e.message : "PDF konnte nicht geladen werden.");
      setOffen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={() => void oeffnen()} disabled={busy}>{children}</button>
      {fehler && <span className="aus-field-error" role="alert">{fehler}</span>}
      {offen && (
        <PdfVorschau
          daten={pdf?.blob ?? null}
          dateiname={pdf?.name ?? dateiname}
          onDownload={pdf ? () => teileOderLadeHerunter(pdf.blob, pdf.name) : undefined}
          onClose={() => setOffen(false)}
        />
      )}
    </>
  );
}
