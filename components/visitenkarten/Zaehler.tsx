"use client";

import { useEffect, useRef } from "react";
import type { Quelle } from "@/lib/visitenkarten/url";

/**
 * Zählt einen Aufruf, sobald die Seite im Browser läuft (Linkvorschauen und Crawler führen kein JavaScript aus).
 * Ohne Cookies und ohne lokale Speicherung. Danach wird ?s=… aus der Adresszeile entfernt,
 * damit ein weitergeleiteter Link als „link“ zählt.
 */
export function Zaehler({ slug, quelle }: { slug: string; quelle: Quelle }) {
  const gezaehlt = useRef(false);
  useEffect(() => {
    if (gezaehlt.current) return; // Strict Mode im Entwicklungsmodus führt Effekte doppelt aus
    gezaehlt.current = true;
    const body = JSON.stringify({ t: "view", s: quelle });
    fetch(`/k/${encodeURIComponent(slug)}/e`, {
      method: "POST",
      body,
      keepalive: true,
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
    }).catch(() => {});
    if (window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [slug, quelle]);
  return null;
}
