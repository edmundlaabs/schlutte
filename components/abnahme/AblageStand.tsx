"use client";

import { useEffect } from "react";
import { setzeAblageIds } from "@/lib/abnahme/ablage-stand";

/** Meldet die gerade angezeigten Dokument-IDs der Ablage an den „Aktualisieren“-Knopf (zeigt selbst nichts an). */
export function AblageStand({ ids }: { ids: string[] }) {
  const schluessel = ids.join(",");
  useEffect(() => {
    setzeAblageIds(schluessel ? schluessel.split(",") : []);
    return () => setzeAblageIds(null);
  }, [schluessel]);
  return null;
}
