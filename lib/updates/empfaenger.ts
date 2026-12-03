/**
 * Empfänger der Update-Mail. Rein, getestet in empfaenger.test.ts.
 * Alle aktiven Mitarbeiter mit gültiger, eigener Adresse; geteilte Adressen fallen raus (dieselbe Regel wie beim
 * Sperren/Löschen von Logins: `emailGeteiltMit`), jede Adresse höchstens einmal.
 */
import { emailGeteiltMit, normalisiereEmail, type MitarbeiterAdresse } from "../auth/email-geteilt.ts";
import { isSyntheticLoginEmail } from "../auth/login-email.ts";
import { istEmail } from "../mail/send.ts";
import { teileName } from "../mitarbeiter-name.ts";

export type MitarbeiterZeile = MitarbeiterAdresse & { name: string };

export type Empfaenger = { employeeId: string; name: string; vorname: string; email: string };

export type Ausschlussgrund = "keine E-Mail" | "ungültige Adresse" | "nur Login-Adresse" | "geteilte Adresse" | "doppelte Adresse";

export type Ausgeschlossen = { employeeId: string; name: string; email: string; grund: Ausschlussgrund };

export function ermittleEmpfaenger(mitarbeiter: readonly MitarbeiterZeile[]): { empfaenger: Empfaenger[]; ausgeschlossen: Ausgeschlossen[] } {
  const empfaenger: Empfaenger[] = [];
  const ausgeschlossen: Ausgeschlossen[] = [];
  const vergeben = new Set<string>();
  const aktive = mitarbeiter.filter((m) => m.is_active === true);
  const sortiert = aktive.slice().sort((a, b) => a.name.localeCompare(b.name, "de"));
  for (const m of sortiert) {
    const email = (m.email ?? "").trim();
    const raus = (grund: Ausschlussgrund) => ausgeschlossen.push({ employeeId: m.id, name: m.name, email, grund });
    if (!email) { raus("keine E-Mail"); continue; }
    if (!istEmail(email)) { raus("ungültige Adresse"); continue; }
    if (isSyntheticLoginEmail(email)) { raus("nur Login-Adresse"); continue; }
    if (emailGeteiltMit(email, m.id, mitarbeiter, true)) { raus("geteilte Adresse"); continue; }
    const k = normalisiereEmail(email);
    if (vergeben.has(k)) { raus("doppelte Adresse"); continue; }
    vergeben.add(k);
    empfaenger.push({ employeeId: m.id, name: m.name, vorname: teileName(m.name).vorname, email: email.replace(/\s+/g, "") });
  }
  return { empfaenger, ausgeschlossen };
}
