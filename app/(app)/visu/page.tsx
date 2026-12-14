import type { Metadata } from "next";
import Link from "next/link";
import { ladeProjekte } from "@/lib/data/visu";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Übersicht" };

const STATUS: Record<string, string> = { entwurf: "Entwurf", in_arbeit: "In Arbeit", fertig: "Fertig", archiviert: "Archiviert" };

export default async function VisuUebersichtPage() {
  const { projekte, tabelleFehlt } = await ladeProjekte(false);
  return (
    <>
      <header className="aus-head">
        <span className="aus-eyebrow">Visu · Planung und Tools</span>
        <h1 className="aus-h1">Übersicht</h1>
        <p className="aus-lede">
          Vectorworks-Renderings fotorealistisch aufbereiten: Parkett einsetzen, Wände matt, Licht wie im Foto.
          Geometrie, Möbel und Farben bleiben exakt erhalten.
        </p>
        <div className="aus-head-actions">
          <Link href="/visu/neu" className="aus-btn aus-btn-primary">Neues Projekt</Link>
        </div>
      </header>
      {tabelleFehlt ? (
        <div className="aus-note is-danger" role="alert"><div className="aus-note-body"><p className="aus-note-title">Datenbank noch nicht eingerichtet</p><p>Die Migration 20261214_visu.sql fehlt.</p></div></div>
      ) : projekte.length === 0 ? (
        <div className="aus-empty">
          <p className="aus-empty-title">Noch keine Projekte</p>
          <p className="aus-help">Mit „Neues Projekt“ Vectorworks-PDFs hochladen.</p>
        </div>
      ) : (
        <section className="aus-section" aria-label="Zuletzt bearbeitet">
          <ul className="aus-list">
            {projekte.map((p) => (
              <li key={p.id}>
                <Link href={`/visu/projekt/${p.id}`} className="aus-item">
                  <span className="aus-item-thumb visu-thumb">
                    {p.vorschauUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.vorschauUrl} alt="" loading="lazy" />
                    ) : null}
                  </span>
                  <span className="aus-item-main">
                    <span className="aus-item-title">{p.titel}</span>
                    <span className="aus-item-meta">
                      {[p.kommission_nr, p.kunde, `${p.anzahlAnsichten} Ansicht${p.anzahlAnsichten === 1 ? "" : "en"}`, p.erstellerName].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="aus-item-side">
                    <span className="aus-chip is-plain">{STATUS[p.status] ?? p.status}</span>
                    <span className="aus-item-meta">{formatDate(p.updated_at)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
