"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { aendereBehebungAction, legeZweiteAbnahmeAn } from "@/app/(app)/abnahme/actions";
import { anzahlOffen, gruppiereBehebung, type BehebungPunkt } from "@/lib/abnahme/behebung";
import { EntprelltInput } from "./EntprelltFeld";

const ART: Record<BehebungPunkt["art"], string> = { mangel: "Mangel", fehlt: "fehlt", nicht_pruefbar: "nicht prüfbar" };

/**
 * Behebungsliste: gruppiert nach Verantwortlich (intern / extern / noch nicht zugeordnet), abhakbar.
 * Daneben: „2. Abnahme“ – neues Protokoll nur mit den noch offenen Punkten.
 */
export function BehebungListe({ protokollId, kopf, punkte: start, folgeAbnahmen }: { protokollId: string; kopf: string; punkte: BehebungPunkt[]; folgeAbnahmen: { id: string; status: string }[] }) {
  const router = useRouter();
  const [punkte, setPunkte] = useState(start);
  const [fehler, setFehler] = useState("");
  const [filter, setFilter] = useState<"alle" | "intern" | "extern">("alle");
  const [pending, start_] = useTransition();
  const gruppen = gruppiereBehebung(punkte);
  const offen = anzahlOffen(punkte);

  function aendere(p: BehebungPunkt, patch: Parameters<typeof aendereBehebungAction>[2]) {
    setFehler("");
    const vorher = punkte;
    setPunkte((l) => l.map((x) => (x.punktKey !== p.punktKey ? x : {
      ...x,
      ...(patch.verantwortlich !== undefined ? { verantwortlich: patch.verantwortlich, firma: patch.verantwortlich === "extern" ? x.firma : "" } : {}),
      ...(patch.firma !== undefined ? { firma: patch.firma } : {}),
      ...(patch.behoben !== undefined ? { behobenAt: patch.behoben ? new Date().toISOString() : null } : {}),
    })));
    void aendereBehebungAction(protokollId, p.punktKey, patch).then((r) => {
      if (!r.ok) {
        setPunkte(vorher);
        setFehler(r.error);
      }
    });
  }

  function folge() {
    setFehler("");
    start_(async () => {
      const r = await legeZweiteAbnahmeAn(protokollId, filter);
      if (!r.ok) return setFehler(r.error);
      router.push(`/abnahme/protokoll/${r.data.id}`);
    });
  }

  const gruppe = (titel: string, liste: BehebungPunkt[], hinweis?: string) => (
    <section className="aus-card abn-beh-gruppe" key={titel}>
      <h2 className="aus-h2">{titel} ({liste.length})</h2>
      {hinweis && liste.length > 0 && <p className="aus-muted">{hinweis}</p>}
      {liste.length === 0 ? <p className="aus-muted">Keine Punkte.</p> : (
        <ul className="aus-list">
          {liste.map((p) => (
            <li key={p.punktKey} className={`aus-item abn-beh-punkt${p.behobenAt ? " is-behoben" : ""}`}>
              <label className="abn-check" aria-label={`${p.titel} behoben`}>
                <input type="checkbox" checked={Boolean(p.behobenAt)} onChange={(e) => aendere(p, { behoben: e.target.checked })} />
              </label>
              <div className="aus-item-main">
                <span className={p.art === "nicht_pruefbar" ? "abn-chip" : "abn-chip is-bad"}>{ART[p.art]}</span>{" "}
                <strong>{p.titel}</strong>
                <div className="aus-item-meta">{[p.raum, p.bemerkung, p.frist && `Frist ${p.frist}`].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="abn-beh-zuordnung">
                <select className="aus-select" aria-label="Verantwortlich" value={p.verantwortlich ?? ""} onChange={(e) => aendere(p, { verantwortlich: (e.target.value || null) as "intern" | "extern" | null })}>
                  {p.art === "nicht_pruefbar" && <option value="">nicht zugeordnet</option>}
                  <option value="intern">intern (wir)</option>
                  <option value="extern">extern</option>
                </select>
                {p.verantwortlich === "extern" && (
                  <EntprelltInput className="aus-input" aria-label="Gewerk / Firma" placeholder="Gewerk / Firma, z. B. Elektriker, Maler" wert={p.firma} onWert={(v) => aendere(p, { firma: v })} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <>
      <div className="aus-card abn-beh-kopf">
        <p><strong>{offen}</strong> von {punkte.length} Punkten noch offen.</p>
        <div className="aus-actions">
          <button type="button" className="aus-btn aus-btn-secondary" onClick={() => window.print()}>Behebungsliste drucken / als PDF</button>
          <select className="aus-select" aria-label="Umfang der 2. Abnahme" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="alle">2. Abnahme: alle offenen Punkte</option>
            <option value="intern">2. Abnahme: nur intern</option>
            <option value="extern">2. Abnahme: nur extern</option>
          </select>
          <button type="button" className="aus-btn aus-btn-primary" disabled={pending || offen === 0} onClick={folge}>{pending ? "Wird angelegt …" : "2. Abnahme anlegen"}</button>
        </div>
        {folgeAbnahmen.length > 0 && (
          <p className="aus-muted">Bereits angelegt: {folgeAbnahmen.map((f, i) => (
            <span key={f.id}>{i > 0 && ", "}<Link href={`/abnahme/protokoll/${f.id}`}>2. Abnahme ({f.status === "abgeschlossen" ? "abgeschlossen" : "in Arbeit"})</Link></span>
          ))}</p>
        )}
        {fehler && <p className="aus-field-error" role="alert">{fehler}</p>}
      </div>
      <p className="abn-nur-druck">{kopf}</p>
      {gruppe("Intern (wir)", gruppen.intern)}
      {gruppe("Extern", gruppen.extern)}
      {gruppe("Noch nicht zugeordnet", gruppen.offen, "Nicht prüfbare Punkte brauchen keine Zuordnung, bis sie geprüft werden können. Mängel sind automatisch intern; extern lässt sich je Punkt mit Gewerk/Firma eintragen.")}
    </>
  );
}
