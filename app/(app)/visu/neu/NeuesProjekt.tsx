"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DateiAuswahl } from "@/components/visu/DateiAuswahl";
import { ProjektFelder, type ProjektWerte } from "@/components/visu/ProjektFelder";
import { useAnsichtenUpload } from "@/components/visu/useAnsichtenUpload";
import { projektAnlegenAction } from "../actions";

/** Neues Projekt: Angaben, Dateien ablegen (Aufbereitung startet sofort), „Anlegen und hochladen“. */
export function NeuesProjekt() {
  const router = useRouter();
  const upload = useAnsichtenUpload();
  const [werte, setWerte] = useState<ProjektWerte>({ titel: "", kommission_nr: "", notiz: "" });
  const [fehler, setFehler] = useState<{ text: string; felder?: Record<string, string> } | null>(null);
  const [projektId, setProjektId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const bereit = upload.eintraege.filter((e) => e.status === "bereit" || (e.status === "fehler" && e.ansicht)).length;
  const aufbereitung = upload.eintraege.some((e) => e.status === "aufbereiten");
  const gesperrt = pending || upload.laeuft;

  function anlegen() {
    setFehler(null);
    startTransition(async () => {
      let id = projektId;
      if (!id) {
        const r = await projektAnlegenAction(werte);
        if (!r.ok) return setFehler({ text: r.error, felder: r.fieldErrors });
        id = r.daten.id;
        setProjektId(id); // bei Upload-Fehlern nicht ein zweites Projekt anlegen
      }
      const { fehler: f } = await upload.hochladen(id, upload.eintraege);
      if (f) return setFehler({ text: `${f} Ansicht(en) nicht hochgeladen. Das Projekt ist angelegt – erneut versuchen oder später auf der Projektseite ergänzen.` });
      router.push(`/visu/projekt/${id}`);
    });
  }

  return (
    <div className="aus-form">
      {fehler && <div className="aus-note is-danger" role="alert"><div className="aus-note-body"><p>{fehler.text}</p></div></div>}
      <section className="aus-card">
        <div className="aus-card-head"><h2 className="aus-card-title">Projekt</h2><span className="aus-index">01</span></div>
        <ProjektFelder werte={werte} onChange={setWerte} fieldErrors={fehler?.felder} />
      </section>
      <section className="aus-card">
        <div className="aus-card-head"><h2 className="aus-card-title">Ansichten</h2><span className="aus-index">02</span></div>
        <DateiAuswahl eintraege={upload.eintraege} gesperrt={gesperrt} onDateien={upload.hinzufuegen} onEntfernen={upload.entfernen} onUmbenennen={upload.umbenennen} />
      </section>
      <div className="aus-actions">
        <button type="button" className="aus-btn aus-btn-primary" onClick={anlegen} disabled={gesperrt || aufbereitung || !werte.titel.trim()}>
          {gesperrt ? "Wird angelegt …" : bereit ? `Anlegen und ${bereit} Ansicht${bereit === 1 ? "" : "en"} hochladen` : "Projekt anlegen"}
        </button>
        {projektId && !gesperrt && <a className="aus-btn aus-btn-quiet" href={`/visu/projekt/${projektId}`}>Zum Projekt</a>}
      </div>
    </div>
  );
}
