"use client";

import { useSearchParams } from "next/navigation";

/** Aktueller Query-String (z. B. "?neu=regie"); reagiert auch auf Link-Navigation. Aufrufer brauchen eine Suspense-Grenze. */
export function useSuchString(): string {
  const s = useSearchParams()?.toString() ?? "";
  return s ? `?${s}` : "";
}
