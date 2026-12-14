"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DateiAuswahl } from "@/components/visu/DateiAuswahl";
import { useAnsichtenUpload } from "@/components/visu/useAnsichtenUpload";
import { ansichtLoeschenAction, ansichtUmbenennenAction } from "../../actions";

export type AnsichtKarte = {
  id: string; name: string; breite: number | null; hoehe: number | null; quelle: string | null;
  vorschauUrl: string | null; originalUrl: string | null; freigegeben: boolean;
};

/** Ansichten des Projekts (Vorschau, Name, Größe, Quelle), umbenennen, löschen, weitere hochladen. */
export function ProjektAnsichten({ projektId, ansichten, gesperrt }: { projektId: string; ansichten: AnsichtKarte[]; gesperrt: boolean }) {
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
                </div>
                {!gesperrt && (
                  <button
                    type="button" className="aus-btn aus-btn-quiet aus-btn-sm" disabled={pending}
                    onClick={() => {
                      if (!window.confirm(`„${a.name}“ mit allen Versionen und Dateien löschen? Das lässt sich nicht rückgängig machen.`)) return;
                      ausfuehren(() => ansichtLoeschenAction(a.id), `„${a.name}“ gelöscht.`);
                    }}
                  >Löschen</button>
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
