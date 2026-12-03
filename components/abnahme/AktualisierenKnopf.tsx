"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { aktualisiertMeldung, anzahlNeu, darfAutoAktualisieren, leseAblageIds, serverNeuer, uhrzeit } from "@/lib/abnahme/ablage-stand";
import { alleDokumente } from "@/lib/abnahme/offline/db";
import { SYNC_EVENT } from "@/lib/abnahme/offline/sync";
import { useWarteAnzeige } from "@/components/ui/useWarteAnzeige";

/**
 * Lädt nur die Abnahme-Daten neu (kein Seiten-Reload, kein Service-Worker-/Cache-Update):
 * - Ablage: `router.refresh()` holt die Server-Komponente neu; URL (Filter, Suche), Scrollposition und Client-State bleiben.
 * - Begehung: das vorhandene Sync-Ereignis lässt die Liste neu laden. Lokale Dokumente werden nie überschrieben;
 *   ist ein Protokoll offen und der Server hat eine neuere Fassung, erscheint nur ein Hinweis.
 */
export function AktualisierenKnopf() {
  const router = useRouter();
  const suche = useSearchParams();
  const offeneId = suche.get("id");
  const [laeuft, starte] = useTransition();
  useWarteAnzeige(laeuft, "Daten werden aktualisiert");
  const [busy, setBusy] = useState(false);
  const [stand, setStand] = useState<Date>(() => new Date());
  const [meldung, setMeldung] = useState("");
  const letzte = useRef<number | null>(null);
  const vorher = useRef<string[] | null>(null);
  const laufend = useRef(false);
  const pendingMeldung = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const zeigeMeldung = useCallback((text: string) => {
    setMeldung(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMeldung(""), 4000);
  }, []);

  const aktualisiere = useCallback(
    async (still: boolean) => {
      if (laufend.current) return;
      laufend.current = true;
      setBusy(true);
      try {
        if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline");
        // Erreichbarkeit prüfen (und Revisionen für den Hinweis bei geöffnetem Protokoll holen).
        const res = await fetch("/api/abnahme/liste", { cache: "no-store" });
        if (!res.ok || res.redirected) throw new Error("nicht erreichbar");
        const daten = (await res.json()) as { protokolle?: { id: string; rev?: number }[]; regieberichte?: { id: string; rev?: number }[] };
        let hinweis = "";
        if (offeneId) {
          const lokal = (await alleDokumente()).find((e) => e.doc.id === offeneId);
          const serv = [...(daten.protokolle ?? []), ...(daten.regieberichte ?? [])].find((x) => x.id === offeneId);
          if (lokal && serverNeuer(serv?.rev, lokal.doc.rev)) {
            hinweis = "Auf dem Server gibt es eine neuere Version dieses Protokolls. Ihre Eingaben bleiben erhalten; beim Synchronisieren wird abgeglichen.";
          }
        }
        vorher.current = leseAblageIds();
        window.dispatchEvent(new Event(SYNC_EVENT)); // Begehungsliste neu laden
        starte(() => router.refresh());
        letzte.current = Date.now();
        setStand(new Date());
        if (hinweis) zeigeMeldung(hinweis);
        else if (!still) pendingMeldung.current = true;
      } catch {
        if (!still) zeigeMeldung("Keine Verbindung – Daten nicht aktualisiert");
      } finally {
        laufend.current = false;
        setBusy(false);
      }
    },
    [offeneId, router, zeigeMeldung]
  );

  // Nach dem Neuladen der Ablage: neue Protokolle zählen (erst nachdem die Ablage ihre IDs gemeldet hat).
  useEffect(() => {
    if (laeuft || !pendingMeldung.current) return;
    pendingMeldung.current = false;
    const t = setTimeout(() => zeigeMeldung(aktualisiertMeldung(anzahlNeu(vorher.current, leseAblageIds()))), 0);
    return () => clearTimeout(t);
  }, [laeuft, zeigeMeldung]);

  // Automatisch beim Zurückkehren in die App, höchstens einmal pro Minute, nie während getippt wird.
  useEffect(() => {
    const auto = () => {
      if (document.visibilityState !== "visible") return;
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
      if (!darfAutoAktualisieren(Date.now(), letzte.current)) return;
      void aktualisiere(true);
    };
    document.addEventListener("visibilitychange", auto);
    window.addEventListener("focus", auto);
    return () => {
      document.removeEventListener("visibilitychange", auto);
      window.removeEventListener("focus", auto);
    };
  }, [aktualisiere]);

  useEffect(() => {
    letzte.current = Date.now();
  }, []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const arbeitet = busy || laeuft;
  return (
    <div className="abn-side-aktion">
      <button type="button" className="abn-side-aktualisieren" onClick={() => void aktualisiere(false)} disabled={arbeitet} aria-busy={arbeitet} title="Aktualisieren">
        <svg className={`abn-side-icon${arbeitet ? " is-dreht" : ""}`} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v5h-5" />
        </svg>
        <span className="abn-side-label">Aktualisieren</span>
      </button>
      <div className="abn-side-stand abn-side-label">Zuletzt aktualisiert: {uhrzeit(stand)}</div>
      <div className="abn-side-meldung" role="status" aria-live="polite">{meldung}</div>
    </div>
  );
}
