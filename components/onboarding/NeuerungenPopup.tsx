"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { neuerungGesehenAction } from "@/app/(onboarding)/actions";
import type { RegelNeuerung } from "@/lib/onboarding/typen";
import "@/styles/release.css";
import "@/styles/onboarding.css";

const nieAbonnieren = () => () => {};
const AUSGENOMMEN = ["/app", "/login", "/registrieren", "/passwort-", "/print"];

/**
 * Neuerungen der Regeln nach einer Regeländerung (Vorrang vor dem Release-Popup).
 * Keine Sperre: Schließen blendet es nur für diesen Besuch aus; erst „Gesehen“ speichert –
 * bis dahin erscheint es bei jedem Login wieder.
 */
export function NeuerungenPopup({ version, neuerungen }: { version: string; neuerungen: RegelNeuerung[] }) {
  const pathname = usePathname() ?? "/";
  const [zu, setZu] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const imBrowser = useSyncExternalStore(nieAbonnieren, () => true, () => false);
  const sichtbar = !zu && !AUSGENOMMEN.some((p) => pathname.startsWith(p)) && !pathname.startsWith("/konto/onboarding");

  useEffect(() => {
    if (!sichtbar) return;
    const vorher = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>(".release-primary")?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setZu(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      vorher?.focus?.();
    };
  }, [sichtbar]);

  const gesehen = async () => {
    setLaeuft(true);
    setFehler(null);
    const r = await neuerungGesehenAction().catch(() => ({ ok: false, fehler: "Keine Verbindung." }));
    setLaeuft(false);
    if (r.ok) setZu(true);
    else setFehler(r.fehler ?? "Konnte nicht gespeichert werden.");
  };

  if (!sichtbar || !imBrowser) return null;

  return createPortal(
    <div className="release-backdrop">
      <div ref={dialogRef} className="release-dialog" role="dialog" aria-modal="true" aria-labelledby="neuerung-titel">
        <div className="release-head">
          <div>
            <span className="release-kicker">Regeln · Stand {version}</span>
            <h2 id="neuerung-titel">Neuerungen in den Regeln</h2>
          </div>
          <button type="button" className="release-close" aria-label="Später ansehen" onClick={() => setZu(true)}>×</button>
        </div>
        <div className="release-body">
          {neuerungen.length === 0 ? (
            <p className="release-intro">Die Regeln wurden aktualisiert. Den aktuellen Stand findest du unter „Onboarding &amp; Regeln“.</p>
          ) : (
            neuerungen.map((n) => (
              <section key={n.version} style={{ marginBottom: 16 }}>
                <p className="release-intro" style={{ marginBottom: 8 }}>{n.datum}</p>
                <ul className="ob-neu-liste">
                  {n.punkte.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </section>
            ))
          )}
          {fehler && <p className="ob-fehler" role="alert">{fehler}</p>}
        </div>
        <div className="release-foot">
          <Link href="/konto/onboarding" className="release-link" onClick={() => setZu(true)}>Alle Regeln ansehen</Link>
          <button type="button" className="release-primary" onClick={gesehen} disabled={laeuft}>
            {laeuft ? "Speichern …" : "Gesehen"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
