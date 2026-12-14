"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { OberflaecheLabel, LABEL_W_MM, LABEL_H_MM } from "@/components/print/OberflaecheLabel";
import { DeleteDocumentButton } from "@/app/(app)/werkstatt/kommissionen/[nr]/DeleteDocumentButton";
import { formatDate } from "@/lib/utils";
import type { OberflaecheArchivEintrag } from "@/lib/data/documents";
import type { OberflaecheFormData } from "@/lib/types";

const THUMB_SCALE = 0.3;
const MM_PX = 96 / 25.4;

/** Kurzbeschreibung der Behandlung für die Karte, z. B. „Geölt · Lackiert“. */
function behandlung(fd: OberflaecheFormData): string {
  const teile = [fd.oiled && "Geölt", fd.stained && "Gebeizt", fd.lacquered && "Lackiert"].filter(Boolean);
  return teile.length ? teile.join(" · ") : "Ohne Behandlung";
}

export function OberflaecheArchiv({
  commissionNo,
  eintraege,
}: {
  commissionNo: string;
  eintraege: OberflaecheArchivEintrag[];
}) {
  // Auswahl: Dokument-ID → Anzahl im Druck (Vorgabe: gespeicherte Anzahl des Labels).
  const [auswahl, setAuswahl] = useState<Map<string, number>>(new Map());

  const toggle = (e: OberflaecheArchivEintrag) =>
    setAuswahl((prev) => {
      const next = new Map(prev);
      if (next.has(e.id)) next.delete(e.id);
      else next.set(e.id, e.formData.labelCount);
      return next;
    });

  const setAnzahl = (id: string, n: number) =>
    setAuswahl((prev) => new Map(prev).set(id, Math.max(1, Math.min(200, Math.floor(n) || 1))));

  const alleGewaehlt = eintraege.length > 0 && auswahl.size === eintraege.length;
  const alleUmschalten = () =>
    setAuswahl(alleGewaehlt ? new Map() : new Map(eintraege.map((e) => [e.id, e.formData.labelCount])));

  // Reihenfolge im Druck = Reihenfolge im Archiv.
  const gewaehlt = eintraege.filter((e) => auswahl.has(e.id));
  const labelSumme = gewaehlt.reduce((s, e) => s + (auswahl.get(e.id) ?? 1), 0);
  const blaetter = Math.ceil(labelSumme / 2);

  const druckeAuswahl = () => {
    if (gewaehlt.length === 0) return;
    const l = gewaehlt.map((e) => `${e.id}:${auswahl.get(e.id) ?? 1}`).join(",");
    window.open(`/print-personal/oberflaeche/auswahl?l=${encodeURIComponent(l)}`, "_blank", "noopener");
  };

  if (eintraege.length === 0) {
    return (
      <div style={{ border: "1px dashed var(--border-strong)", padding: "28px 32px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontFamily: "var(--font-sans)", fontSize: 14, color: "var(--fg)", fontWeight: 500 }}>
            Für diese Kommission gibt es noch kein Label.
          </div>
          <div style={{ fontFamily: "var(--font-sans)", fontSize: 13, color: "var(--fg-muted)", marginTop: 4 }}>
            Jedes gespeicherte Label landet hier im Archiv und lässt sich später kopieren und gemeinsam drucken.
          </div>
        </div>
        <Link href={`/personal/oberflaeche/${commissionNo}/neu`} className="grb-btn grb-btn-ghost">
          <Icon name="plus" size={14} /> Erstes Label anlegen
        </Link>
      </div>
    );
  }

  const thumbW = LABEL_W_MM * MM_PX * THUMB_SCALE;
  const thumbH = LABEL_H_MM * MM_PX * THUMB_SCALE;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Auswahlleiste: klebt oben, damit „Auswahl drucken“ beim Scrollen erreichbar bleibt. */}
      <div
        style={{
          position: "sticky",
          top: 0,
          zIndex: 5,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
          padding: "12px 16px",
          border: "1px solid var(--border)",
          background: "var(--bg-raised)",
        }}
      >
        <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
          <input type="checkbox" checked={alleGewaehlt} onChange={alleUmschalten} aria-label="Alle Labels auswählen" />
          <span className="grb-eyebrow">
            {auswahl.size === 0
              ? `${eintraege.length} ${eintraege.length === 1 ? "Label" : "Labels"} im Archiv`
              : `${auswahl.size} gewählt · ${labelSumme} ${labelSumme === 1 ? "Etikett" : "Etiketten"} · ${blaetter} Blatt A4`}
          </span>
        </label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {auswahl.size > 0 && (
            <button type="button" className="grb-btn grb-btn-quiet" onClick={() => setAuswahl(new Map())}>
              Auswahl aufheben
            </button>
          )}
          <button type="button" className="grb-btn grb-btn-primary" onClick={druckeAuswahl} disabled={auswahl.size === 0}>
            <Icon name="print" size={14} /> Auswahl drucken
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 400px), 1fr))", gap: 20 }}>
        {eintraege.map((e) => {
          const fd = e.formData;
          const selected = auswahl.has(e.id);
          return (
            <article
              key={e.id}
              style={{
                border: selected ? "1px solid var(--accent)" : "1px solid var(--border)",
                outline: selected ? "1px solid var(--accent)" : "none",
                background: "var(--bg-raised)",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div style={{ display: "flex", gap: 14, padding: 14 }}>
                <button
                  type="button"
                  onClick={() => toggle(e)}
                  aria-pressed={selected}
                  aria-label={selected ? "Label abwählen" : "Label auswählen"}
                  style={{ padding: 0, border: "1px solid var(--border-strong)", background: "#fff", cursor: "pointer", flexShrink: 0, width: thumbW, height: thumbH, overflow: "hidden" }}
                >
                  <div style={{ transform: `scale(${THUMB_SCALE})`, transformOrigin: "top left", width: `${LABEL_W_MM}mm`, height: `${LABEL_H_MM}mm`, pointerEvents: "none" }}>
                    <OberflaecheLabel data={fd} />
                  </div>
                </button>

                <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0, flex: 1 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input type="checkbox" checked={selected} onChange={() => toggle(e)} />
                    <span className="grb-eyebrow">{selected ? "Ausgewählt" : "Auswählen"}</span>
                  </label>
                  <div style={{ fontFamily: "var(--font-display)", fontSize: 17, color: "var(--fg)", lineHeight: 1.2, overflowWrap: "anywhere" }}>
                    {fd.position || "Ohne Position"}
                  </div>
                  <div style={{ fontFamily: "var(--font-sans)", fontSize: 13, color: "var(--fg-muted)", lineHeight: 1.4 }}>
                    {fd.woodType || "Holzart offen"}
                    <br />
                    {behandlung(fd)}
                  </div>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--fg-subtle)", lineHeight: 1.6, marginTop: "auto" }}>
                    {formatDate(e.createdAt)} · <span style={{ color: "var(--accent)" }}>{e.by}</span>
                    <br />
                    {e.printCount > 0 ? `${e.printCount}× gedruckt, zuletzt ${formatDate(e.lastPrintedAt)}` : "noch nicht gedruckt"}
                  </div>
                  {selected && (
                    <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className="grb-eyebrow">Anzahl</span>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        step={1}
                        inputMode="numeric"
                        value={auswahl.get(e.id) ?? 1}
                        onChange={(ev) => setAnzahl(e.id, parseInt(ev.target.value, 10))}
                        className="grb-input"
                        style={{ width: 72, padding: "4px 8px" }}
                      />
                    </label>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 4, borderTop: "1px solid var(--hairline)", padding: "6px 8px", marginTop: "auto" }}>
                <Link href={`/personal/oberflaeche/${commissionNo}/neu?von=${e.id}`} className="grb-btn-link" style={{ fontSize: 11, padding: "6px 8px", display: "inline-flex", alignItems: "center", gap: 6 }} title="Als neues Label kopieren">
                  <Icon name="duplicate" size={13} /> Kopieren
                </Link>
                <Link href={`/personal/oberflaeche/${commissionNo}/${e.id}/bearbeiten`} className="grb-btn-link" style={{ fontSize: 11, padding: "6px 8px", display: "inline-flex", alignItems: "center", gap: 6 }} title="Bearbeiten">
                  <Icon name="edit" size={13} /> Bearbeiten
                </Link>
                <Link
                  href={`/print-personal/oberflaeche/document/${e.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="grb-btn-link"
                  style={{ fontSize: 11, padding: "6px 8px", display: "inline-flex", alignItems: "center", gap: 6 }}
                  title={`Nur dieses Label drucken (${fd.labelCount}×)`}
                >
                  <Icon name="print" size={13} /> Drucken
                </Link>
                <span style={{ marginLeft: "auto" }}>
                  <DeleteDocumentButton commissionNo={commissionNo} documentId={e.id} label="Auftragsoberfläche" />
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
