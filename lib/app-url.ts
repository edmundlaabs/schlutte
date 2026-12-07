/**
 * Basis-URL der Schlutte für Links in Mails (Server und Browser, ohne "use client").
 * Reihenfolge: NEXT_PUBLIC_APP_URL → NEXT_PUBLIC_PUBLIC_BASE_URL → Standard (https://intern.grabner.design).
 * Nie leer und nie hart im Aufrufer codiert; ohne Slash am Ende.
 * Hinweis: Next.js ersetzt `process.env.NEXT_PUBLIC_…` nur bei direktem Zugriff, deshalb keine dynamischen Schlüssel.
 */
import { STANDARD_BASIS_URL } from "./abnahme/public-token.ts";

export function appBasisUrl(
  env: { app?: string; publicBase?: string } = {
    app: process.env.NEXT_PUBLIC_APP_URL,
    publicBase: process.env.NEXT_PUBLIC_PUBLIC_BASE_URL,
  }
): string {
  const b = env.app?.trim() || env.publicBase?.trim() || STANDARD_BASIS_URL;
  return b.replace(/\/+$/, "");
}

/** Link auf die Protokoll-Detailseite (nach dem Login führt proxy.ts über ?next= wieder dorthin). */
export function protokollLink(id: string, basis: string = appBasisUrl()): string {
  return `${basis.replace(/\/+$/, "")}/abnahme/protokoll/${encodeURIComponent(id)}`;
}
