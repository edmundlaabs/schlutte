/**
 * Prüfung des Cron-Geheimnisses (1.27.0): `Authorization: Bearer <CRON_SECRET>` (so sendet Vercel Cron) oder
 * `x-cron-secret: <CRON_SECRET>` (pg_net). Vergleich konstantzeitig über SHA-256 beider Werte. Ohne gesetztes
 * Geheimnis (oder kürzer als 16 Zeichen) wird nie etwas akzeptiert. Getestet in cron-auth.test.ts.
 */
import { createHash, timingSafeEqual } from "node:crypto";

const h = (s: string) => createHash("sha256").update(s, "utf8").digest();

export function geheimnisAusHeadern(headers: { get(name: string): string | null }): string | null {
  const auth = headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (m) return m[1].trim();
  const x = headers.get("x-cron-secret");
  return x ? x.trim() : null;
}

export function cronErlaubt(gegeben: string | null | undefined, erwartet: string | null | undefined = process.env.CRON_SECRET): boolean {
  const soll = (erwartet ?? "").trim();
  if (soll.length < 16 || !gegeben) return false;
  return timingSafeEqual(h(gegeben), h(soll));
}
