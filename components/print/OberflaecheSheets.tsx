import { OberflaecheLabel } from "@/components/print/OberflaecheLabel";
import type { OberflaecheFormData } from "@/lib/types";

/** Verteilt eine Label-Liste auf Blätter à 2 (links, rechts). Letztes Blatt bei ungerader Zahl nur links. */
export function imposeLabels<T>(labels: T[]): Array<[T, T | null]> {
  const sheets: Array<[T, T | null]> = [];
  for (let i = 0; i < labels.length; i += 2) sheets.push([labels[i], labels[i + 1] ?? null]);
  return sheets;
}

/** Ein Dokument mit `labelCount` identischen Kopien als Label-Liste. */
export function labelsForDocument(data: OberflaecheFormData): OberflaecheFormData[] {
  const n = Math.max(1, Math.floor(data.labelCount) || 1);
  return Array.from({ length: n }, () => data);
}

/**
 * Imposition: A4 quer (297 × 210 mm), je Blatt zwei A5-Labels nebeneinander, 100 %.
 * Die Labels werden fortlaufend gesetzt – auch über mehrere Dokumente hinweg (Sammeldruck).
 * Ungerade Anzahl → letztes Blatt nur links belegt.
 * Schnittmarken (1 cm × 1 pt) oben und unten auf der Mittellinie bei 148,5 mm, 4 mm vom Rand versetzt.
 */
export function OberflaecheSheets({ labels }: { labels: OberflaecheFormData[] }) {
  const sheets = imposeLabels(labels);
  return (
    <>
      {sheets.map(([left, right], i) => (
        <article key={i} className="imposition-sheet" data-sheet={i + 1}>
          <span aria-hidden className="imposition-mark imposition-mark--top" />
          <span aria-hidden className="imposition-mark imposition-mark--bottom" />
          <div className="imposition-slot"><OberflaecheLabel data={left} /></div>
          <div className="imposition-slot">{right && <OberflaecheLabel data={right} />}</div>
        </article>
      ))}
    </>
  );
}
