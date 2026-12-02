"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { registriereAbnahmeSw } from "@/lib/abnahme/offline/sw-register";
import { lokaleArt } from "@/lib/abnahme/offline/store";
import { LokaleListe } from "./LokaleListe";
import { Protokollansicht } from "./Protokollansicht";
import { RegieEditor } from "./RegieEditor";
import { vorladenPdfVorschau } from "../PdfVorschau";
import { vorladenLokalPdf } from "@/lib/abnahme/pdf/lade";

/** Einstieg der Begehung: eine Client-Shell (offline aus dem Service-Worker-Cache), Daten aus IndexedDB. */
export function BegehungApp() {
  // Die Dokument-ID steht in der URL (?id=…). useSearchParams reagiert auch auf Navigation per Link
  // („Öffnen“ in der Liste, „Zur Liste“), die kein popstate-Ereignis auslöst.
  const suche = useSearchParams();
  const id = suche.get("id");
  const [art, setArt] = useState<"abnahme" | "regie" | null>(null);
  useEffect(() => {
    if (!id) return;
    let aktiv = true;
    void lokaleArt(id).then((a) => aktiv && setArt(a ?? "abnahme"));
    return () => {
      aktiv = false;
    };
  }, [id]);
  useEffect(() => {
    void registriereAbnahmeSw();
    // PDF-Vorschau (pdf.js + Worker) einmal online laden, damit sie danach offline im Cache liegt.
    vorladenPdfVorschau();
    // PDF-Generator gleich mitladen: Klappt „Vorschau“/„Abschließen“ auch dann, wenn inzwischen eine neue App-Version
    // ausgeliefert wurde (die Dateien der alten Version gibt es dann auf dem Server nicht mehr).
    vorladenLokalPdf();
  }, []);
  if (!id) return <LokaleListe regieOeffnen={suche.get("neu") === "regie"} />;
  if (!art) return null;
  return art === "regie" ? <RegieEditor key={id} id={id} /> : <Protokollansicht key={id} id={id} />;
}
