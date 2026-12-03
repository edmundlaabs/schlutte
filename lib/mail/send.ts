/**
 * Zentraler Mailversand der Schlutte (Resend, per fetch – keine Library).
 * Konfiguration nur über Umgebungsvariablen:
 *   RESEND_API_KEY  – API-Key (nie im Code)
 *   MAIL_FROM       – Absender, z. B. "Grabner Design <abnahme@deine-domain.de>" (Domain bei Resend verifiziert)
 *   MAIL_COPY_TO    – optional: interne Kopie (BCC) für alle Abnahme-/Regie-Mails (nicht für Update-Mails)
 *   MAIL_FROM_UPDATES – Absender der Update-Mails an die Mitarbeiter, z. B. "Schlutte <schlutte@grabner.design>".
 *                       Fehlt er, werden keine Update-Mails verschickt (kein Rückfall auf MAIL_FROM).
 *   MAIL_REDIRECT_TO – Testschutz: gesetzt = ALLE Mails gehen nur an diese Adresse (kein BCC),
 *                      Betreff mit „[TEST → ursprünglicher Empfänger]“. Zum Livegang löschen.
 * Ohne Konfiguration wird nichts verschickt; das Ergebnis sagt es ausdrücklich (kein stilles Verschlucken).
 */

export type MailAnhang = { filename: string; content: Uint8Array };
export type MailInput = {
  to: string;
  bcc?: string[];
  subject: string;
  text: string;
  /** Optional: HTML-Fassung (der Text bleibt als Fallback). */
  html?: string;
  /** Optional: Antwortadresse (Reply-To), z. B. der durchführende Mitarbeiter – der Absender ist noreply. */
  replyTo?: string;
  attachments?: MailAnhang[];
  /** Optional: eigener Absender (Standard: MAIL_FROM). Update-Mails setzen MAIL_FROM_UPDATES. */
  from?: string;
  /** Optional: Idempotency-Key für Resend (gleicher Schlüssel + gleicher Inhalt = keine zweite Mail, 24 h). */
  idempotencyKey?: string;
};
export type MailResult = { ok: true; id: string; umgeleitetAn?: string } | { ok: false; error: string; nichtKonfiguriert?: boolean };

export function mailKonfiguriert(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

export function interneKopie(): string[] {
  return (process.env.MAIL_COPY_TO ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

/** Umleitungsadresse (Testschutz) oder null. */
export function mailUmleitung(): string | null {
  const r = (process.env.MAIL_REDIRECT_TO ?? "").trim();
  return r || null;
}

/** Reine Logik der Umleitung (testbar): Empfänger, BCC und Betreff, wie sie an Resend gehen. */
export function wendeUmleitungAn(
  input: { to: string; bcc?: string[]; subject: string },
  umleitung: string | null
): { to: string; bcc: string[] | undefined; subject: string; umgeleitetAn?: string } {
  const to = input.to.trim();
  if (!umleitung) return { to, bcc: input.bcc?.filter(istEmail), subject: input.subject };
  return { to: umleitung, bcc: undefined, subject: `[TEST → ${to}] ${input.subject}`, umgeleitetAn: umleitung };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const istEmail = (s: string) => EMAIL.test(s.trim());

function base64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

/** Absender der Update-Mails (MAIL_FROM_UPDATES) oder null. */
export function absenderUpdates(): string | null {
  const f = (process.env.MAIL_FROM_UPDATES ?? "").trim();
  return f || null;
}

const idempotenzHeader = (k?: string): Record<string, string> => (k ? { "Idempotency-Key": k.slice(0, 256) } : {});

export async function sendeMail(input: MailInput): Promise<MailResult> {
  const key = process.env.RESEND_API_KEY;
  const from = input.from?.trim() || process.env.MAIL_FROM;
  if (!key || !from) {
    return { ok: false, error: "Mailversand ist nicht konfiguriert (RESEND_API_KEY / MAIL_FROM fehlen).", nichtKonfiguriert: true };
  }
  if (!istEmail(input.to)) return { ok: false, error: "Ungültige Empfängeradresse." };
  const umleitung = mailUmleitung();
  if (umleitung && !istEmail(umleitung)) return { ok: false, error: "MAIL_REDIRECT_TO ist keine gültige Adresse; es wird nichts gesendet." };
  const ziel = wendeUmleitungAn(input, umleitung);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...idempotenzHeader(input.idempotencyKey) },
      body: JSON.stringify({
        from,
        to: [ziel.to],
        bcc: ziel.bcc,
        subject: ziel.subject,
        text: input.text,
        html: input.html,
        ...(input.replyTo && istEmail(input.replyTo) ? { reply_to: input.replyTo.trim() } : {}),
        attachments: input.attachments?.map((a) => ({ filename: a.filename, content: base64(a.content) })),
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !json.id) return { ok: false, error: json.message ?? `Resend antwortete mit ${res.status}.` };
    return { ok: true, id: json.id, umgeleitetAn: ziel.umgeleitetAn };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Mailversand fehlgeschlagen." };
  }
}

/** Resend-Batch: höchstens 100 Mails je Aufruf (Doku 12/2026), ohne Anhänge. */
export const BATCH_MAX = 100;

/** Teilt eine Liste in Blöcke à höchstens `max` Einträge (Reihenfolge bleibt). */
export function teileInBloecke<T>(liste: readonly T[], max = BATCH_MAX): T[][] {
  if (max < 1) throw new Error("Blockgröße muss mindestens 1 sein.");
  const out: T[][] = [];
  for (let i = 0; i < liste.length; i += max) out.push(liste.slice(i, i + max));
  return out;
}

export type BatchMail = Pick<MailInput, "to" | "subject" | "text" | "html" | "replyTo">;

/**
 * Body eines Batch-Aufrufs (rein, testbar): je Mail ein eigener Empfänger (kein BCC, keine fremden Adressen),
 * `MAIL_REDIRECT_TO` greift je Mail wie bei `sendeMail`.
 */
export function baueBatchBody(mails: readonly BatchMail[], from: string, umleitung: string | null) {
  return mails.map((m) => {
    const ziel = wendeUmleitungAn({ to: m.to, subject: m.subject }, umleitung);
    return {
      from,
      to: [ziel.to],
      subject: ziel.subject,
      text: m.text,
      html: m.html,
      ...(m.replyTo && istEmail(m.replyTo) ? { reply_to: m.replyTo.trim() } : {}),
    };
  });
}

/**
 * Verschickt bis zu 100 Mails in einem Aufruf an `/emails/batch`. Ergebnis je Mail in derselben Reihenfolge; scheitert der
 * Aufruf als Ganzes, bekommt jede Mail des Blocks denselben Fehler (nie still verschluckt).
 * `idempotencyKey` gilt bei Resend je Aufruf (nicht je Mail), 24 h lang.
 */
export async function sendeMailBatch(mails: readonly BatchMail[], opt: { from: string; idempotencyKey?: string }): Promise<MailResult[]> {
  const alleFehler = (error: string, nichtKonfiguriert?: boolean): MailResult[] => mails.map(() => ({ ok: false as const, error, nichtKonfiguriert }));
  if (mails.length === 0) return [];
  if (mails.length > BATCH_MAX) return alleFehler(`Höchstens ${BATCH_MAX} Mails je Block.`);
  const key = process.env.RESEND_API_KEY;
  if (!key || !opt.from.trim()) return alleFehler("Mailversand ist nicht konfiguriert (RESEND_API_KEY / Absender fehlen).", true);
  const umleitung = mailUmleitung();
  if (umleitung && !istEmail(umleitung)) return alleFehler("MAIL_REDIRECT_TO ist keine gültige Adresse; es wird nichts gesendet.");
  const ungueltig = mails.findIndex((m) => !istEmail(m.to));
  if (ungueltig >= 0) return alleFehler(`Ungültige Empfängeradresse im Block (${mails[ungueltig].to}).`);
  try {
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...idempotenzHeader(opt.idempotencyKey) },
      body: JSON.stringify(baueBatchBody(mails, opt.from.trim(), umleitung)),
    });
    const json = (await res.json().catch(() => ({}))) as { data?: { id?: string }[]; message?: string };
    if (!res.ok || !Array.isArray(json.data)) return alleFehler(json.message ?? `Resend antwortete mit ${res.status}.`);
    return mails.map((_, i) => {
      const id = json.data?.[i]?.id;
      return id ? { ok: true as const, id, umgeleitetAn: umleitung ?? undefined } : { ok: false as const, error: "Resend lieferte für diese Mail keine ID." };
    });
  } catch (e) {
    return alleFehler(e instanceof Error ? e.message : "Mailversand fehlgeschlagen.");
  }
}
