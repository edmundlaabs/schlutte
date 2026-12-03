import type { VersandEintrag } from "@/lib/data/abnahme";
import { formatDatumZeit } from "@/lib/abnahme/i18n";

/** Kompaktes Versandprotokoll neben dem Senden-Knopf: wann, an wen (Kopie), Ergebnis, ausgelöst von. Neueste zuerst. */
export function VersandListe({ eintraege, laedt = false, hinweis }: { eintraege: VersandEintrag[]; laedt?: boolean; hinweis?: string }) {
  return (
    <div className="abn-versandliste" aria-label="Versandprotokoll">
      <span className="aus-label">Versandprotokoll</span>
      {eintraege.length === 0 ? (
        <p className="aus-muted">{laedt ? "Wird geladen …" : hinweis || "Noch nicht versendet."}</p>
      ) : (
        <ul>
          {eintraege.map((v) => (
            <li key={v.id}>
              <div className="abn-versandliste-kopf">
                <span className="abn-versandliste-zeit">{formatDatumZeit(v.gesendet_at ?? v.ausgeloest_at, "de")}</span>
                <span className={v.status === "gesendet" ? "abn-chip is-ok" : v.status === "fehler" ? "abn-chip is-bad" : "abn-chip"}>{v.status}</span>
              </div>
              <div className="abn-versandliste-an">{v.an}</div>
              {v.kopie && <div className="aus-muted">Kopie: {v.kopie}</div>}
              {v.ausgeloest_von_name && <div className="aus-muted">von {v.ausgeloest_von_name}</div>}
              {v.fehler && <div className={v.status === "gesendet" ? "aus-muted" : "aus-field-error"}>{v.fehler}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
