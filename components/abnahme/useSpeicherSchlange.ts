"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { hatUngespeichertes, type SpeicherStand } from "@/lib/abnahme/speicher-zustand";

export type Ergebnis = { ok: true } | { ok: false; error: string };
type Auftrag = { key: string; label: string; ausfuehren: () => Promise<Ergebnis>; status: "laeuft" | "fehler"; fehler?: string; nr: number };

/**
 * Warteschlange für Änderungen der Mängelliste (1.12.0): Jede Änderung geht sofort an den Server. Was scheitert, bleibt
 * hier stehen (gleicher Schlüssel = neuere Änderung ersetzt die ältere) und wird mit `erneut()` noch einmal geschickt.
 * Aufträge mit demselben Schlüssel laufen nacheinander, damit eine ältere Antwort keine neuere überholt.
 * Solange etwas offen ist, warnt der Browser beim Verlassen der Seite.
 */
export function useSpeicherSchlange() {
  const auftraege = useRef(new Map<string, Auftrag>());
  const ketten = useRef(new Map<string, Promise<void>>());
  const zaehler = useRef(0);
  // Abbild der Aufträge für die Anzeige (Refs werden beim Rendern nicht gelesen).
  const [liste, setListe] = useState<Pick<Auftrag, "key" | "label" | "status" | "fehler">[]>([]);
  const [erneutFehlgeschlagen, setErneutFehlgeschlagen] = useState(false);
  const neuZeichnen = useCallback(() => setListe([...auftraege.current.values()].map(({ key, label, status, fehler }) => ({ key, label, status, fehler }))), []);

  const starte = useCallback((a: Auftrag): Promise<boolean> => {
    const vorher = ketten.current.get(a.key) ?? Promise.resolve();
    let erfolg = false;
    const lauf = vorher.then(async () => {
      // Inzwischen durch eine neuere Änderung mit demselben Schlüssel ersetzt: nichts mehr senden.
      if (auftraege.current.get(a.key)?.nr !== a.nr) return;
      a.status = "laeuft";
      neuZeichnen();
      let r: Ergebnis;
      try {
        r = await a.ausfuehren();
      } catch (e) {
        r = { ok: false, error: e instanceof Error ? e.message : "Netzwerkfehler" };
      }
      if (auftraege.current.get(a.key)?.nr !== a.nr) return;
      if (r.ok) {
        auftraege.current.delete(a.key);
        erfolg = true;
      } else {
        a.status = "fehler";
        a.fehler = r.error;
      }
      neuZeichnen();
    });
    ketten.current.set(a.key, lauf);
    return lauf.then(() => erfolg);
  }, [neuZeichnen]);

  /** Neue Änderung: sofort senden; bei Fehler bleibt sie für „Speichern“ stehen. */
  const einreihen = useCallback((key: string, label: string, ausfuehren: () => Promise<Ergebnis>) => {
    const a: Auftrag = { key, label, ausfuehren, status: "laeuft", nr: ++zaehler.current };
    auftraege.current.set(key, a);
    setErneutFehlgeschlagen(false);
    neuZeichnen();
    return starte(a);
  }, [starte, neuZeichnen]);

  /** Alle fehlgeschlagenen Änderungen erneut senden. */
  const erneut = useCallback(async () => {
    const offen = [...auftraege.current.values()].filter((a) => a.status === "fehler");
    const ergebnisse = await Promise.all(offen.map((a) => starte(a)));
    setErneutFehlgeschlagen(ergebnisse.some((ok) => !ok));
  }, [starte]);

  const stand: SpeicherStand = {
    laufend: liste.filter((a) => a.status === "laeuft").length,
    fehlgeschlagen: liste.filter((a) => a.status === "fehler").length,
    erneutFehlgeschlagen,
  };
  const ungespeichert = hatUngespeichertes(stand);

  useEffect(() => {
    if (!ungespeichert) return;
    const warnen = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warnen);
    return () => window.removeEventListener("beforeunload", warnen);
  }, [ungespeichert]);

  const fehlerTexte = liste.filter((a) => a.status === "fehler").map((a) => `${a.label}: ${a.fehler ?? "Fehler"}`);
  return { einreihen, erneut, stand, fehlerTexte };
}
