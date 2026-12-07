"use client";

import { useEffect, useState } from "react";
import type { RegieMangel } from "@/lib/abnahme/regie-logic";
import { deDatum, regieBelegung, type RegieMangelEintrag, type RegieMangelGruppe } from "@/lib/abnahme/regie-maengel";

const ART: Record<RegieMangelEintrag["art"], string> = { mangel: "Mangel", fehlt: "fehlt", nicht_pruefbar: "nicht prüfbar" };

const protokollName = (p: RegieMangelGruppe["protokoll"]) => {
  const am = p.abgeschlossenAt ? ` vom ${new Date(p.abgeschlossenAt).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" })}` : "";
  return `${p.zweite ? "2. Abnahme" : "Abnahme"}${am}${p.titel ? ` · ${p.titel}` : ""}`;
};

/**
 * Regiebericht „Aus Mängelliste übernehmen“ (1.18.0): alle Mängellisten-Punkte der Kommission (alle abgeschlossenen
 * Protokolle inkl. 2. Abnahme), gruppiert nach Protokoll und Raum, ohne Vorauswahl. Punkte, die schon in diesem oder
 * einem anderen Regiebericht stehen, sind gesperrt. Nur online (die Mängelliste liegt auf dem Server).
 */
export function MaengelAuswahlDialog({ kommissionNr, regieId, lokalVerknuepft, onUebernehmen, onCancel }: {
  kommissionNr: string;
  regieId: string;
  lokalVerknuepft: ReadonlySet<string>;
  onUebernehmen: (maengel: RegieMangel[]) => void;
  onCancel: () => void;
}) {
  const [gruppen, setGruppen] = useState<RegieMangelGruppe[] | null>(null);
  const [fehler, setFehler] = useState("");
  const [wahl, setWahl] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let aktiv = true;
    (async () => {
      try {
        const res = await fetch(`/api/abnahme/regie-maengel?nr=${encodeURIComponent(kommissionNr.trim())}`, { cache: "no-store" });
        if (res.redirected) throw new Error("Bitte neu anmelden.");
        const j = (await res.json()) as { ok: boolean; gruppen?: RegieMangelGruppe[]; error?: string };
        if (!res.ok || !j.ok) throw new Error(j.error ?? "Mängelliste konnte nicht geladen werden.");
        if (aktiv) setGruppen(j.gruppen ?? []);
      } catch (e) {
        if (aktiv) setFehler(e instanceof Error ? e.message : "Mängelliste konnte nicht geladen werden (keine Verbindung?).");
      }
    })();
    return () => {
      aktiv = false;
    };
  }, [kommissionNr]);

  const alle = (gruppen ?? []).flatMap((g) => g.raeume.flatMap((r) => r.punkte));
  function umschalten(id: string, an: boolean) {
    setWahl((s) => {
      const n = new Set(s);
      if (an) n.add(id);
      else n.delete(id);
      return n;
    });
  }
  function uebernehmen() {
    const gewaehlt = alle.filter((p) => wahl.has(p.id) && regieBelegung(p, regieId, lokalVerknuepft).frei);
    onUebernehmen(gewaehlt.map((p) => ({ id: p.id, raum: p.raum, titel: p.titel, bemerkung: p.bemerkung, behobenAt: p.behobenAt })));
  }

  return (
    <div className="abn-modal" role="dialog" aria-modal="true" aria-labelledby="abn-regie-maengel-titel">
      <div className="abn-modal-card abn-regie-maengel">
        <h2 id="abn-regie-maengel-titel" className="aus-h2">Aus Mängelliste übernehmen · Kommission {kommissionNr}</h2>
        {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
        {!gruppen && !fehler && <p className="aus-muted">Mängelliste wird geladen …</p>}
        {gruppen && gruppen.length === 0 && <p className="aus-muted">Zu dieser Kommission gibt es keine abgeschlossenen Protokolle mit Mängelliste.</p>}
        {gruppen?.map((g) => (
          <section key={g.protokoll.id} className="abn-regie-maengel-gruppe">
            <h3>{protokollName(g.protokoll)}</h3>
            {g.raeume.map((r) => (
              <div key={r.raum || "–"}>
                <h4>{r.raum || "Ohne Raum"}</h4>
                <ul className="aus-list">
                  {r.punkte.map((p) => {
                    const b = regieBelegung(p, regieId, lokalVerknuepft);
                    return (
                      <li key={p.id} className={`abn-regie-maengel-punkt${b.frei ? "" : " is-belegt"}`}>
                        <label>
                          <input type="checkbox" disabled={!b.frei} checked={b.frei && wahl.has(p.id)} onChange={(e) => umschalten(p.id, e.target.checked)} />
                          <span>
                            <span className={p.art === "nicht_pruefbar" ? "abn-chip" : "abn-chip is-bad"}>{ART[p.art]}</span>{" "}
                            {p.behobenAt && <span className="abn-chip is-ok">behoben {new Date(p.behobenAt).toLocaleDateString("de-DE")}</span>}{" "}
                            <strong>{p.titel}</strong>
                            {p.bemerkung && <span className="aus-item-meta">{p.bemerkung}</span>}
                            {p.verantwortlich === "extern" && <span className="aus-item-meta">extern</span>}
                          </span>
                        </label>
                        {!b.frei && (b.verweis
                          ? <a className="abn-beh-regie" href={`/abnahme/regie/ansicht/${b.verweis.id}`} target="_blank" rel="noreferrer">in Regiebericht vom {deDatum(b.verweis.datum)}</a>
                          : <span className="aus-muted">steht schon in diesem Regiebericht</span>)}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>
        ))}
        <div className="aus-actions abn-modal-actions">
          <button type="button" className="aus-btn aus-btn-secondary" onClick={onCancel}>Abbrechen</button>
          <button type="button" className="aus-btn aus-btn-primary" disabled={wahl.size === 0} onClick={uebernehmen}>
            {wahl.size === 0 ? "Übernehmen" : `${wahl.size} ${wahl.size === 1 ? "Punkt" : "Punkte"} übernehmen`}
          </button>
        </div>
      </div>
    </div>
  );
}
