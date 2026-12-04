"use server";

import { revalidatePath } from "next/cache";
import {
  createOrder,
  updateOrder,
  deleteOrder,
  placeOrder,
  finishBatch,
  getBatch,
} from "@/lib/data/orders";
import { getActiveEmployees } from "@/lib/data/employees";
import { getCurrentUserContext } from "@/lib/auth/roles";
import { hasAdminRights } from "@/lib/auth/app-role";
import { isSyntheticLoginEmail } from "@/lib/auth/login-email";
import { absenderUpdates, istEmail, sendeMail } from "@/lib/mail/send";
import { STANDARD_BASIS_URL } from "@/lib/abnahme/public-token";
import { teileName } from "@/lib/mitarbeiter-name";
import { BESTELLER, baueAnfrageMail, baueErledigtMail, positionenJeMitarbeiter } from "@/lib/bestellliste/mail";
import type { CreateOrderInput } from "@/lib/types";

/** `hinweis`: Aktion hat geklappt, aber z. B. eine Mail ging nicht raus (wird angezeigt, nicht verschluckt). */
export type ActionResult = { error?: string; hinweis?: string };

const basisUrl = () => process.env.NEXT_PUBLIC_PUBLIC_BASE_URL?.trim() || STANDARD_BASIS_URL;
/** Absender wie bei den Update-Mails (schlutte@…), sonst der Standardabsender. */
const absender = () => absenderUpdates() ?? undefined;

function eigeneMail(email: string | null | undefined): string | undefined {
  const e = (email ?? "").trim();
  return e && istEmail(e) && !isSyntheticLoginEmail(e) ? e : undefined;
}

/** Bestellt/storniert dürfen Noah sowie CEO/Admin (Vertretung). */
export async function darfBestellungAbschliessen(): Promise<boolean> {
  const ctx = await getCurrentUserContext();
  if (!ctx) return false;
  const kuerzel = ctx.employee?.initials?.toUpperCase();
  const mail = (ctx.employee?.email ?? ctx.email ?? "").toLowerCase();
  return kuerzel === BESTELLER.initials || mail === BESTELLER.email || hasAdminRights(ctx.role);
}

export async function createOrderAction(input: CreateOrderInput): Promise<ActionResult> {
  try {
    await createOrder(input);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unbekannter Fehler." };
  }
  revalidatePath("/bestellliste");
  return {};
}

export async function updateOrderAction(id: string, input: CreateOrderInput): Promise<ActionResult> {
  try {
    await updateOrder(id, input);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unbekannter Fehler." };
  }
  revalidatePath("/bestellliste");
  return {};
}

export async function deleteOrderAction(id: string): Promise<ActionResult> {
  try {
    await deleteOrder(id);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unbekannter Fehler." };
  }
  revalidatePath("/bestellliste");
  return {};
}

/** Offene Liste bei Noah aufgeben → „Wird bestellt“ + Mail an Noah. */
export async function placeOrderAction(): Promise<ActionResult> {
  let batchId: string;
  const ctx = await getCurrentUserContext();
  try {
    batchId = await placeOrder(ctx?.employee?.initials);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unbekannter Fehler." };
  }
  revalidatePath("/bestellliste");

  const batch = await getBatch(batchId);
  if (!batch) return { hinweis: `Aufgegeben, aber die Mail an ${BESTELLER.name} konnte nicht erstellt werden.` };
  const m = baueAnfrageMail({
    positionen: batch.orders,
    aufgegebenVon: ctx?.employee?.name?.trim() || ctx?.employee?.initials || "Ein Mitarbeiter",
    basisUrl: basisUrl(),
  });
  const r = await sendeMail({ to: BESTELLER.email, subject: m.subject, text: m.text, html: m.html, replyTo: eigeneMail(ctx?.employee?.email ?? ctx?.email), from: absender(), idempotencyKey: `bestellung-anfrage-${batchId}` });
  if (!r.ok) return { hinweis: `Aufgegeben, aber die Mail an ${BESTELLER.name} ging nicht raus: ${r.error}` };
  return {};
}

/** Noah: Stapel als bestellt oder storniert abschließen, mit Bemerkung → Mail an alle Mitarbeiter mit Positionen darin. */
export async function finishBatchAction(batchId: string, status: "bestellt" | "storniert", bemerkung: string): Promise<ActionResult> {
  if (status !== "bestellt" && status !== "storniert") return { error: "Ungültiger Status." };
  if (!(await darfBestellungAbschliessen())) return { error: `Nur ${BESTELLER.name} (oder CEO/Admin) kann Bestellungen abschließen.` };
  const ctx = await getCurrentUserContext();
  const remark = String(bemerkung ?? "").trim().slice(0, 2000);
  try {
    const geaendert = await finishBatch(batchId, status, ctx?.employee?.initials, remark);
    if (!geaendert) return { error: "Diese Bestellung wurde bereits abgeschlossen." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Unbekannter Fehler." };
  }
  revalidatePath("/bestellliste");

  const batch = await getBatch(batchId);
  if (!batch) return { hinweis: "Gespeichert, aber die Mails an die Mitarbeiter konnten nicht erstellt werden." };
  const erledigtVon = teileName(ctx?.employee?.name).vorname || ctx?.employee?.initials || BESTELLER.name;
  const mitarbeiter = await getActiveEmployees();
  const fehler: string[] = [];
  for (const [kuerzel, positionen] of positionenJeMitarbeiter(batch.orders)) {
    const ma = mitarbeiter.find((e) => e.initials?.toUpperCase() === kuerzel);
    const to = eigeneMail(ma?.email);
    if (!to) {
      fehler.push(`${kuerzel}: keine E-Mail-Adresse hinterlegt`);
      continue;
    }
    const m = baueErledigtMail({ status, vorname: teileName(ma?.name).vorname, positionen, bemerkung: remark, erledigtVon, basisUrl: basisUrl() });
    const r = await sendeMail({ to, subject: m.subject, text: m.text, html: m.html, replyTo: eigeneMail(ctx?.employee?.email ?? ctx?.email), from: absender(), idempotencyKey: `bestellung-${status}-${batchId}-${kuerzel}` });
    if (!r.ok) fehler.push(`${kuerzel}: ${r.error}`);
  }
  return fehler.length ? { hinweis: `Gespeichert. Nicht benachrichtigt: ${fehler.join("; ")}` } : {};
}
