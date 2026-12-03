/**
 * Versandkern der Update-Mails: Rechte, Blöcke, Idempotency-Keys, „erneut senden nur an Fehlgeschlagene“.
 * Rein bis auf die übergebene Sende-Funktion (getestet in versand.test.ts); Datenbank und Umgebung liegen in der
 * Server Action (app/(app)/admin/updates/actions.ts).
 */
import { hasAdminRights, type AppRole } from "../auth/app-role.ts";
import { BATCH_MAX, teileInBloecke, type BatchMail, type MailResult } from "../mail/send.ts";
import type { Empfaenger } from "./empfaenger.ts";

export const NUR_ADMIN = "Nur CEO und Administratoren dürfen Update-Mails senden.";

export function darfUpdatesSenden(rolle: AppRole | null | undefined): boolean {
  return hasAdminRights(rolle);
}

/** Schlüssel eines Empfängers in einem Versand (Versand-ID + Mitarbeiter-ID). */
export function empfaengerKey(mailingId: string, employeeId: string): string {
  return `update/${mailingId}/${employeeId}`;
}

/** FNV-1a 32 Bit, hex – kurz, deterministisch, ohne Abhängigkeit. */
function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/**
 * Idempotency-Key eines Batch-Aufrufs. Resend kennt den Schlüssel nur je Aufruf, deshalb ergibt er sich aus den
 * Empfänger-Schlüsseln des Blocks (Reihenfolge egal) und dem Versuch: Doppelklick/Neuladen mit demselben Block = derselbe
 * Schlüssel = keine zweite Mail; „Erneut senden“ zählt den Versuch hoch.
 */
export function blockKey(mailingId: string, versuch: number, employeeIds: readonly string[]): string {
  const keys = employeeIds.map((id) => empfaengerKey(mailingId, id)).sort();
  return `update/${mailingId}/v${versuch}/${employeeIds.length}-${fnv(keys.join("|"))}`;
}

export type EmpfaengerZeile = { employeeId: string; email: string; status: "ok" | "fehler"; resendId: string | null; fehler: string | null; gesendetAm: string | null };

/** Für „Erneut senden“: nur Fehlgeschlagene, nie bereits erfolgreich Belieferte. */
export function nurFehlgeschlagene(zeilen: readonly Pick<EmpfaengerZeile, "employeeId" | "status">[]): string[] {
  const ok = new Set(zeilen.filter((z) => z.status === "ok").map((z) => z.employeeId));
  return Array.from(new Set(zeilen.filter((z) => z.status === "fehler" && !ok.has(z.employeeId)).map((z) => z.employeeId)));
}

export function mailingStatus(anzahlOk: number, anzahlFehler: number): "fertig" | "teilweise" {
  return anzahlFehler === 0 ? "fertig" : "teilweise";
}

export type Sender = (mails: BatchMail[], idempotencyKey: string) => Promise<MailResult[]>;

/**
 * Verschickt je Empfänger eine eigene Mail in Blöcken à höchstens 100. Empfänger in `bereitsOk` werden übersprungen.
 * Liefert je Empfänger eine Zeile (ok/fehler mit Text). Wirft, wenn die Rolle nicht CEO/Admin ist – vor jedem Versand.
 */
export async function versendeUpdate(args: {
  rolle: AppRole | null | undefined;
  mailingId: string;
  versuch: number;
  empfaenger: readonly Empfaenger[];
  bereitsOk?: ReadonlySet<string>;
  baueMail: (e: Empfaenger) => BatchMail;
  sende: Sender;
  jetzt?: () => string;
  /** Fortschritt: erledigt von gesamt. */
  melde?: (erledigt: number, gesamt: number) => void;
  blockGroesse?: number;
}): Promise<EmpfaengerZeile[]> {
  if (!darfUpdatesSenden(args.rolle)) throw new Error(NUR_ADMIN);
  const jetzt = args.jetzt ?? (() => new Date().toISOString());
  const offen = args.empfaenger.filter((e) => !args.bereitsOk?.has(e.employeeId));
  const bloecke = teileInBloecke(offen, Math.min(args.blockGroesse ?? BATCH_MAX, BATCH_MAX));
  const zeilen: EmpfaengerZeile[] = [];
  args.melde?.(0, offen.length);
  for (const block of bloecke) {
    const key = blockKey(args.mailingId, args.versuch, block.map((e) => e.employeeId));
    let ergebnisse: MailResult[];
    try {
      ergebnisse = await args.sende(block.map(args.baueMail), key);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Mailversand fehlgeschlagen.";
      ergebnisse = block.map(() => ({ ok: false as const, error: msg }));
    }
    block.forEach((e, i) => {
      const r = ergebnisse[i] ?? { ok: false as const, error: "Kein Ergebnis für diese Mail." };
      zeilen.push(
        r.ok
          ? { employeeId: e.employeeId, email: e.email, status: "ok", resendId: r.id, fehler: r.umgeleitetAn ? `umgeleitet an ${r.umgeleitetAn}` : null, gesendetAm: jetzt() }
          : { employeeId: e.employeeId, email: e.email, status: "fehler", resendId: null, fehler: r.error, gesendetAm: null }
      );
    });
    args.melde?.(zeilen.length, offen.length);
  }
  return zeilen;
}
