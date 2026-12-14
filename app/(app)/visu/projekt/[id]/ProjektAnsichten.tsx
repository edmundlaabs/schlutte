"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DateiAuswahl } from "@/components/visu/DateiAuswahl";
import { useAnsichtenUpload } from "@/components/visu/useAnsichtenUpload";
import { ansichtHinweisAction, ansichtLoeschenAction, ansichtUmbenennenAction, rechnenAction } from "../../actions";
import type { VersionAnzeige } from "@/lib/data/visu";
import { formatUsd } from "@/lib/visu/auftrag";

export type AnsichtKarte = {
  id: string; name: string; breite: number | null; hoehe: number | null; quelle: string | null;
  vorschauUrl: string | null; originalUrl: string | null; freigegeben: boolean; hinweis: string | null;
  versionen: VersionAnzeige[];
};

const STATUS_TEXT: Record<VersionAnzeige["status"], string> = { wartend: "wartet", laeuft: "rechnet …", fertig: "fertig", fehler: "Fehler", verworfen: "abgebrochen" };

/** Ansichten des Projekts (Vorschau, Name, Größe, Quelle), umbenennen, löschen, weitere hochladen. */
export function ProjektAnsichten({ projektId, ansichten, gesperrt, rechnenMoeglich, bilderJeAnsicht }: { projektId: string; ansichten: AnsichtKarte[]; gesperrt: boolean; rechnenMoeglich: boolean; bilderJeAnsicht: number }) {
  const router = useRouter();
  const upload = useAnsichtenUpload();
  const [meldung, setMeldung] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const bereit = upload.eintraege.filter((e) => e.status === "bereit" || (e.status === "fehler" && e.ansicht)).length;

  const ausfuehren = (fn: () => Promise<{ ok: boolean; error?: string }>, erfolg: string) =>
    startTransition(async () => {
      const r = await fn();
      setMeldung(r.ok ? { ok: true, text: erfolg } : { ok: false, text: r.error ?? "Fehler." });
      if (r.ok) router.refresh();
    });

  return (
    <>
      {meldung && <div className={`aus-note ${meldung.ok ? "is-success" : "is-danger"}`} role={meldung.ok ? "status" : "alert"}><div className="aus-note-body"><p>{meldung.text}</p></div></div>}
      <section className="aus-card" aria-labelledby="visu-ansichten-titel">
        <div className="aus-card-head"><h2 id="visu-ansichten-titel" className="aus-card-title">Ansichten</h2><span className="aus-index">{String(ansichten.length).padStart(2, "0")}</span></div>
        {ansichten.length === 0 ? (
          <p className="aus-help">Noch keine Ansichten. Unten Dateien ablegen.</p>
        ) : (
          <ul className="visu-ansichten">
            {ansichten.map((a) => (
              <li key={a.id} className="visu-ansicht">
                <a className="visu-ansicht-bild" href={a.originalUrl ?? undefined} target="_blank" rel="noreferrer" aria-label={`${a.name} in Originalgröße öffnen`}>
                  {a.vorschauUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.vorschauUrl} alt="" loading="lazy" />
                  ) : <span className="aus-help">keine Vorschau</span>}
                </a>
                <div className="visu-ansicht-text">
                  <AnsichtName id={a.id} name={a.name} gesperrt={gesperrt || pending} onSpeichern={(name) => ausfuehren(() => ansichtUmbenennenAction(a.id, name), "Name gespeichert.")} />
                  <span className="aus-item-meta">{a.breite && a.hoehe ? `${a.breite} × ${a.hoehe} px` : ""}{a.quelle ? ` · ${a.quelle}` : ""}</span>
                  <AnsichtHinweis id={a.id} hinweis={a.hinweis} gesperrt={gesperrt || pending} onSpeichern={(t) => ausfuehren(() => ansichtHinweisAction(a.id, t), "Hinweis gespeichert.")} />
                  {a.versionen.length > 0 && <Versionen versionen={a.versionen} />}
                </div>
                {!gesperrt && (
                  <div className="visu-ansicht-aktionen">
                    <button
                      type="button" className="aus-btn aus-btn-secondary aus-btn-sm" disabled={pending || !rechnenMoeglich || !bilderJeAnsicht}
                      onClick={() => ausfuehren(() => rechnenAction(projektId, [a.id]), `„${a.name}“ wird gerechnet.`)}
                    >Rechnen{bilderJeAnsicht > 1 ? ` (${bilderJeAnsicht})` : ""}</button>
                  <button
                    type="button" className="aus-btn aus-btn-quiet aus-btn-sm" disabled={pending}
                    onClick={() => {
                      if (!window.confirm(`„${a.name}“ mit allen Versionen und Dateien löschen? Das lässt sich nicht rückgängig machen.`)) return;
                      ausfuehren(() => ansichtLoeschenAction(a.id), `„${a.name}“ gelöscht.`);
                    }}
                  >Löschen</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {!gesperrt && (
        <section className="aus-card">
          <div className="aus-card-head"><h2 className="aus-card-title">Weitere Ansichten hinzufügen</h2></div>
          <DateiAuswahl eintraege={upload.eintraege} gesperrt={upload.laeuft} onDateien={upload.hinzufuegen} onEntfernen={upload.entfernen} onUmbenennen={upload.umbenennen} />
          {bereit > 0 && (
            <div className="aus-row">
              <button
                type="button" className="aus-btn aus-btn-primary" disabled={upload.laeuft || upload.eintraege.some((e) => e.status === "aufbereiten")}
                onClick={async () => {
                  const r = await upload.hochladen(projektId, upload.eintraege);
                  if (r.ok) { upload.fertigeEntfernen(); router.refresh(); }
                }}
              >{upload.laeuft ? "Wird hochgeladen …" : `${bereit} Ansicht${bereit === 1 ? "" : "en"} hochladen`}</button>
            </div>
          )}
        </section>
      )}
    </>
  );
}

function AnsichtName({ id, name, gesperrt, onSpeichern }: { id: string; name: string; gesperrt: boolean; onSpeichern: (name: string) => void }) {
  const [wert, setWert] = useState(name);
  const geaendert = wert.trim() !== name;
  return (
    <form className="visu-ansicht-name" onSubmit={(e) => { e.preventDefault(); if (geaendert && wert.trim()) onSpeichern(wert.trim()); }}>
      <input id={`an-${id}`} className="aus-input" aria-label="Name der Ansicht" value={wert} onChange={(e) => setWert(e.target.value)} disabled={gesperrt} />
      {geaendert && <button type="submit" className="aus-btn aus-btn-secondary aus-btn-sm" disabled={gesperrt || !wert.trim()}>Speichern</button>}
    </form>
  );
}

function AnsichtHinweis({ id, hinweis, gesperrt, onSpeichern }: { id: string; hinweis: string | null; gesperrt: boolean; onSpeichern: (t: string) => void }) {
  const [wert, setWert] = useState(hinweis ?? "");
  const geaendert = wert.trim() !== (hinweis ?? "");
  return (
    <form className="visu-ansicht-name" onSubmit={(e) => { e.preventDefault(); if (geaendert) onSpeichern(wert); }}>
      <input id={`ah-${id}`} className="aus-input" aria-label="Hinweis zur Ansicht (englisch)" placeholder="Hinweis (englisch), z. B. Keep the green sofa exactly as is." value={wert} onChange={(e) => setWert(e.target.value)} disabled={gesperrt} maxLength={600} />
      {geaendert && <button type="submit" className="aus-btn aus-btn-secondary aus-btn-sm" disabled={gesperrt}>Speichern</button>}
    </form>
  );
}

function Versionen({ versionen }: { versionen: VersionAnzeige[] }) {
  return (
    <ul className="visu-versionen" aria-label="Versionen">
      {versionen.map((v) => (
        <li key={v.id} className={`visu-version is-${v.status}`}>
          <a className="visu-version-bild" href={v.ergebnisUrl ?? undefined} target="_blank" rel="noreferrer" aria-label={`V${v.nr} ${v.modellLabel} öffnen`}>
            {v.vorschauUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={v.vorschauUrl} alt="" loading="lazy" />
            ) : <span className="aus-help">{STATUS_TEXT[v.status]}</span>}
          </a>
          <span className="visu-version-text">
            <strong>V{v.nr}</strong> · {v.modellLabel}
            <span className="aus-item-meta">{v.status === "fertig" ? formatUsd(v.kosten_usd) : STATUS_TEXT[v.status]}</span>
            {v.fehler && <span className="aus-field-error" title={v.fehler}>{v.fehler.length > 80 ? `${v.fehler.slice(0, 80)} …` : v.fehler}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
