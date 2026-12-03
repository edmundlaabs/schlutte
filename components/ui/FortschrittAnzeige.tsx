"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { abonnieren, alleVorgaenge, anzeigeProzent, keineVorgaenge, starteVorgang, type Vorgang, type VorgangStand } from "@/lib/fortschritt";

/** Karte erst nach dieser Zeit zeigen, damit kurze Aktionen nicht flackern. */
const VERZOEGERUNG_MS = 250;

/**
 * Globale Fortschrittsanzeige (1.12.1), einmal im Root-Layout: oben ein dünner Balken für alles, was läuft (auch
 * Seitenwechsel), unten je laufender Aktion eine Karte mit Titel, Schritt, Balken und Prozent.
 */
export function FortschrittAnzeige() {
  const liste = useSyncExternalStore(abonnieren, alleVorgaenge, keineVorgaenge);
  const [jetzt, setJetzt] = useState(() => Date.now());
  const aktiv = liste.length > 0;

  // Solange etwas läuft, regelmäßig neu zeichnen (Kriechen, Verzögerung, Ausblenden).
  useEffect(() => {
    if (!aktiv) return;
    const t = setInterval(() => setJetzt(Date.now()), 120);
    return () => clearInterval(t);
  }, [aktiv]);

  // Nur zeigen, was mindestens VERZOEGERUNG_MS gelaufen ist (kurze Aktionen blitzen nicht auf).
  const sichtbar = liste.filter((v) => (v.endeAt ?? jetzt) - v.startAt >= VERZOEGERUNG_MS);
  const karten = sichtbar.filter((v) => !v.leise);
  const laufend = sichtbar.filter((v) => v.status === "laeuft");
  const oben = laufend.length ? Math.min(...laufend.map((v) => anzeigeProzent(v, jetzt))) : sichtbar.length ? 100 : 0;

  return (
    <>
      <div className={`fx-oben${sichtbar.length ? " is-an" : ""}${laufend.length ? "" : " is-ende"}`} aria-hidden="true">
        <span style={{ transform: `scaleX(${oben / 100})` }} />
      </div>
      <div className="fx-stapel" role="status" aria-live="polite">
        {karten.map((v) => (
          <Karte key={v.id} v={v} jetzt={jetzt} />
        ))}
      </div>
      <Suspense fallback={null}>
        <Seitenwechsel />
      </Suspense>
    </>
  );
}

function Karte({ v, jetzt }: { v: VorgangStand; jetzt: number }) {
  const p = Math.floor(anzeigeProzent(v, jetzt));
  const fehler = v.status === "fehler";
  return (
    <div className={`fx-karte${v.status !== "laeuft" ? " is-ende" : ""}${fehler ? " is-fehler" : ""}`}>
      <div className="fx-kopf">
        <span className="fx-titel">{v.titel}</span>
        <span className="fx-prozent">{fehler ? "Fehler" : `${p} %`}</span>
      </div>
      <div className="fx-balken" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label={v.titel}>
        <span style={{ transform: `scaleX(${p / 100})` }} />
      </div>
      {v.schritt && <div className="fx-schritt">{v.schritt}</div>}
    </div>
  );
}

/**
 * Seitenwechsel: Klick auf einen internen Link startet einen leisen Vorgang (nur der Balken oben), der endet, sobald die
 * neue Adresse da ist. Next-Links verhindern das Standardverhalten selbst, daher zählt hier nur der Link an sich.
 */
function Seitenwechsel() {
  const pfad = usePathname();
  const suche = useSearchParams();
  const lauf = useRef<{ v: Vorgang; t: ReturnType<typeof setTimeout> } | null>(null);
  const adresse = `${pfad}?${suche.toString()}`;

  useEffect(() => {
    const ende = () => {
      if (!lauf.current) return;
      clearTimeout(lauf.current.t);
      lauf.current.v.fertig();
      lauf.current = null;
    };
    const klick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.dataset.keinFortschritt !== undefined) return;
      let ziel: URL;
      try {
        ziel = new URL(a.href, location.href);
      } catch {
        return;
      }
      if (ziel.origin !== location.origin) return;
      if (ziel.pathname === location.pathname && ziel.search === location.search) return; // nur Anker/gleiche Seite
      if (/\.(pdf|zip|csv|png|jpe?g)$/i.test(ziel.pathname) || ziel.pathname.startsWith("/api/")) return;
      ende();
      const v = starteVorgang("Seite wird geladen", { leise: true, dauerMs: 2500 });
      lauf.current = { v, t: setTimeout(ende, 15000) };
    };
    document.addEventListener("click", klick);
    window.addEventListener("fortschritt:seite-geladen", ende);
    return () => {
      document.removeEventListener("click", klick);
      window.removeEventListener("fortschritt:seite-geladen", ende);
    };
  }, []);

  // Neue Adresse gerendert → Seitenwechsel fertig.
  useEffect(() => {
    window.dispatchEvent(new Event("fortschritt:seite-geladen"));
  }, [adresse]);

  return null;
}
