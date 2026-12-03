import Link from "next/link";
import { anzahlDateien, formatGroesse, summeBytes, type DateiEintrag } from "@/lib/abnahme/dateien";
import type { KommissionsDateien } from "@/lib/data/abnahme-dateien";
import { ArchivAktionen } from "./ArchivAktionen";
import { PdfKnopf } from "./PdfKnopf";

const statusText = (s: string) => (s === "abgeschlossen" ? "abgeschlossen" : s === "in_arbeit" ? "in Arbeit" : s === "entwurf" ? "Entwurf" : "bereit");

function Datei({ d }: { d: DateiEintrag }) {
  return (
    <li className="abn-datei">
      <span className="abn-datei-name">{d.label}</span>
      <span className="abn-muted">{d.datum}</span>
      <span className="abn-datei-size">{formatGroesse(d.size)}</span>
      <span className="abn-datei-aktionen">
        <PdfKnopf href={d.href}>Ansehen / Download</PdfKnopf>
      </span>
      {d.hinweis && <span className="abn-datei-hinweis">{d.hinweis}</span>}
    </li>
  );
}

/**
 * Dateien je Kommission (zugeklappt): je Abnahme nur die aktuelle Fassung, ältere Fassungen gesammelt darunter,
 * Fotos nur als Summe. Dazu Gesamtpaket (ZIP) mit Protokoll und – für Büro/Admin, nach dem ZIP – Löschen der Originalbilder.
 */
export function DateienUebersicht({ daten, offen = false, darfLoeschen = false }: { daten: KommissionsDateien[]; offen?: boolean; darfLoeschen?: boolean }) {
  if (daten.length === 0) return null;
  return (
    <section className="abn-dateien" aria-label="Dateien je Kommission">
      <h2 className="aus-h2">Dateien</h2>
      {daten.map((k) => {
        const bytes = summeBytes(k.gruppen);
        return (
          <details className="abn-dateien-kommission" key={k.key} open={offen}>
            <summary>
              <strong>{k.titel}</strong>
              <span className="abn-muted"> · Dateien ({anzahlDateien(k.gruppen)} · {formatGroesse(bytes)})</span>
            </summary>
            <ArchivAktionen archiv={k.archiv} darfLoeschen={darfLoeschen} />
            {k.gruppen.map((g) => (
              <div className="abn-dateien-gruppe" key={g.key}>
                <div className="abn-dateien-kopf">
                  <Link href={g.link}>{g.titel}</Link>
                  <span className="abn-muted">{statusText(g.status)} · {g.datum.split("-").reverse().join(".")}</span>
                </div>
                <ul className="abn-dateien-liste">
                  {g.aktuell.map((d) => <Datei d={d} key={d.href} />)}
                  {g.fotos.anzahl > 0 && (
                    <li className="abn-datei">
                      <span className="abn-datei-name">Fotos gesamt</span>
                      <span className="abn-muted" />
                      <span className="abn-datei-size">{formatGroesse(g.fotos.bytes)}</span>
                      <span className="abn-datei-aktionen abn-muted">{g.fotos.anzahl} Foto{g.fotos.anzahl === 1 ? "" : "s"}</span>
                    </li>
                  )}
                  {(g.nachher?.anzahl ?? 0) > 0 && (
                    <li className="abn-datei">
                      <span className="abn-datei-name">Nachher-Fotos (Mängelliste)</span>
                      <span className="abn-muted" />
                      <span className="abn-datei-size">{formatGroesse(g.nachher!.bytes)}</span>
                      <span className="abn-datei-aktionen abn-muted">{g.nachher!.anzahl} Foto{g.nachher!.anzahl === 1 ? "" : "s"}</span>
                    </li>
                  )}
                  {g.aktuell.length === 0 && g.fotos.anzahl === 0 && !g.nachher?.anzahl && <li className="abn-muted">Noch keine Dateien.</li>}
                </ul>
                {g.aelter.length > 0 && (
                  <details className="abn-dateien-aelter">
                    <summary>Ältere Fassungen ({g.aelter.length})</summary>
                    <ul className="abn-dateien-liste">{g.aelter.map((d) => <Datei d={d} key={d.href} />)}</ul>
                  </details>
                )}
              </div>
            ))}
          </details>
        );
      })}
    </section>
  );
}
