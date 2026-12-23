import type {
  Order,
  OrderBatch,
  OrderBatchStatus,
  CreateOrderInput,
} from "@/lib/types";
import { ORDER_SUPPLIERS } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDateTime } from "@/lib/utils";
import { dbFehler, pruefeTreffer } from "@/lib/data/db-ergebnis";

interface DBOrder {
  id: string;
  batch_id: string | null;
  supplier: string;
  custom_supplier: string | null;
  article: string | null;
  article_number: string | null;
  quantity: number;
  note: string | null;
  employee_initials: string;
  urgent: boolean | null;
  deliver_by: string | null;
  created_at: string;
}

function toOrder(row: DBOrder): Order {
  return {
    id: row.id,
    supplier: row.supplier,
    customSupplier: row.custom_supplier ?? undefined,
    article: row.article ?? undefined,
    articleNumber: row.article_number ?? undefined,
    quantity: row.quantity,
    note: row.note ?? undefined,
    employeeInitials: row.employee_initials,
    urgent: row.urgent ?? false,
    deliverBy: row.deliver_by ?? undefined,
    createdAt: formatDate(row.created_at),
  };
}

const SELECT =
  "id, batch_id, supplier, custom_supplier, article, article_number, quantity, note, employee_initials, urgent, deliver_by, created_at";

function supplierRank(s: string): number {
  const i = (ORDER_SUPPLIERS as readonly string[]).indexOf(s);
  return i === -1 ? ORDER_SUPPLIERS.length : i;
}

// ─── Reads ──────────────────────────────────────────────────────────────────

/** Offene (noch nicht aufgegebene) Bestellungen — batch_id IS NULL. */
export async function getOpenOrders(): Promise<Order[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(SELECT)
    .is("batch_id", null)
    .order("created_at", { ascending: true });
  if (error) throw dbFehler(error, "Bestellliste konnte nicht geladen werden");
  return (data ?? [])
    .map((r) => toOrder(r as DBOrder))
    .sort(
      (a, b) =>
        supplierRank(a.supplier) - supplierRank(b.supplier) ||
        a.createdAt.localeCompare(b.createdAt)
    );
}

interface DBBatch {
  id: string;
  placed_at: string;
  placed_by_initials: string | null;
  status: string | null;
  done_at: string | null;
  done_by_initials: string | null;
  remark: string | null;
}

const BATCH_SELECT = "id, placed_at, placed_by_initials, status, done_at, done_by_initials, remark";

function toStatus(s: string | null): OrderBatchStatus {
  return s === "angefragt" || s === "storniert" ? s : "bestellt";
}

/**
 * Aufgegebene Bestell-Stapel, neueste zuerst, je mit ihren Positionen.
 * „Wird bestellt“ = status angefragt, Archiv = bestellt/storniert.
 */
export async function getBatches(): Promise<{ inArbeit: OrderBatch[]; archiv: OrderBatch[] }> {
  const supabase = await createClient();
  const { data: batches, error } = await supabase
    .from("order_batches")
    .select(BATCH_SELECT)
    .order("placed_at", { ascending: false });
  if (error) throw dbFehler(error, "Bestellarchiv konnte nicht geladen werden");
  if (!batches || batches.length === 0) return { inArbeit: [], archiv: [] };

  const { data: orders, error: orderErr } = await supabase
    .from("orders")
    .select(SELECT)
    .not("batch_id", "is", null);
  if (orderErr) throw dbFehler(orderErr, "Bestellarchiv konnte nicht geladen werden");

  const byBatch = new Map<string, Order[]>();
  (orders ?? []).forEach((row) => {
    const o = row as DBOrder;
    const list = byBatch.get(o.batch_id as string) ?? [];
    list.push(toOrder(o));
    byBatch.set(o.batch_id as string, list);
  });

  const alle = (batches as DBBatch[]).map((b) => toBatch(b, byBatch.get(b.id) ?? []));
  return {
    // Älteste Anfrage zuerst, damit Noah von oben abarbeitet.
    inArbeit: alle.filter((b) => b.status === "angefragt").reverse(),
    archiv: alle.filter((b) => b.status !== "angefragt"),
  };
}

function toBatch(b: DBBatch, orders: Order[]): OrderBatch {
  return {
    id: b.id,
    placedAt: formatDateTime(b.placed_at),
    placedByInitials: b.placed_by_initials ?? undefined,
    status: toStatus(b.status),
    doneAt: b.done_at ? formatDateTime(b.done_at) : undefined,
    doneByInitials: b.done_by_initials ?? undefined,
    remark: b.remark ?? undefined,
    orders: orders.sort((a, c) => supplierRank(a.supplier) - supplierRank(c.supplier)),
  };
}

/** Einzelner Stapel mit Positionen (für die Mails). */
export async function getBatch(id: string): Promise<OrderBatch | null> {
  const supabase = await createClient();
  const { data: b, error } = await supabase.from("order_batches").select(BATCH_SELECT).eq("id", id).maybeSingle();
  if (error || !b) return null;
  const { data: orders } = await supabase.from("orders").select(SELECT).eq("batch_id", id);
  return toBatch(b as DBBatch, (orders ?? []).map((r) => toOrder(r as DBOrder)));
}

// ─── Writes ─────────────────────────────────────────────────────────────────

function validate(input: CreateOrderInput) {
  if (!input.supplier?.trim()) throw new Error("Lieferant ist erforderlich.");
  if (input.supplier === "Sonstiges" && !input.customSupplier?.trim()) {
    throw new Error("Bei „Sonstiges“ bitte Lieferant/Firma angeben.");
  }
  if (!input.employeeInitials?.trim()) {
    throw new Error("Mitarbeiter ist erforderlich.");
  }
  if (!Number.isFinite(input.quantity) || input.quantity < 1) {
    throw new Error("Menge muss mindestens 1 sein.");
  }
}

function toRow(input: CreateOrderInput) {
  return {
    supplier: input.supplier,
    custom_supplier:
      input.supplier === "Sonstiges" ? input.customSupplier?.trim() || null : null,
    article: input.article?.trim() || null,
    article_number: input.articleNumber?.trim() || null,
    quantity: Math.floor(input.quantity),
    note: input.note?.trim() || null,
    employee_initials: input.employeeInitials.trim(),
    urgent: !!input.urgent,
    deliver_by: input.deliverBy?.trim() || null,
  };
}

export async function createOrder(input: CreateOrderInput): Promise<void> {
  validate(input);
  const supabase = await createClient();
  const { error } = await supabase.from("orders").insert(toRow(input));
  if (error) throw dbFehler(error, "Bestellung konnte nicht angelegt werden");
}

export async function updateOrder(
  id: string,
  input: CreateOrderInput
): Promise<void> {
  validate(input);
  const supabase = await createClient();
  const { data, error } = await supabase.from("orders").update(toRow(input)).eq("id", id).select("id");
  if (error) throw dbFehler(error, "Bestellung konnte nicht gespeichert werden");
  pruefeTreffer(data, "Bestellung konnte nicht gespeichert werden");
}

export async function deleteOrder(id: string): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("orders").delete().eq("id", id).select("id");
  if (error) throw dbFehler(error, "Bestellung konnte nicht gelöscht werden");
  pruefeTreffer(data, "Bestellung konnte nicht gelöscht werden");
}

/**
 * Gesamte offene Liste bei Noah aufgeben: legt einen Stapel mit Status „angefragt“ an und hängt alle offenen
 * Bestellungen daran. Danach ist die offene Liste leer, der Stapel steht unter „Wird bestellt“.
 * Gibt die ID des neuen Stapels zurück.
 */
export async function placeOrder(placedByInitials?: string): Promise<string> {
  const supabase = await createClient();

  const { data: open, error: readErr } = await supabase
    .from("orders")
    .select("id")
    .is("batch_id", null);
  if (readErr) throw new Error(`Fehler: ${readErr.message}`);
  if (!open || open.length === 0) {
    throw new Error("Es gibt keine offenen Bestellungen zum Aufgeben.");
  }

  const { data: batch, error: batchErr } = await supabase
    .from("order_batches")
    .insert({ placed_by_initials: placedByInitials || null, status: "angefragt" })
    .select("id")
    .single();
  if (batchErr || !batch) throw new Error(`Fehler beim Aufgeben: ${batchErr?.message}`);

  // Nur die eben gelesenen Positionen übernehmen (was parallel neu dazukommt, bleibt offen).
  const { error: updErr } = await supabase
    .from("orders")
    .update({ batch_id: batch.id })
    .in("id", open.map((o) => o.id))
    .is("batch_id", null);
  if (updErr) throw new Error(`Fehler beim Aufgeben: ${updErr.message}`);
  return batch.id as string;
}

/**
 * Noah schließt einen angefragten Stapel ab: „bestellt“ oder „storniert“, optional mit Bemerkung.
 * Nur aus Status „angefragt“ heraus (doppelter Klick ändert nichts). Gibt false zurück, wenn schon erledigt.
 */
export async function finishBatch(
  id: string,
  status: "bestellt" | "storniert",
  doneByInitials: string | undefined,
  remark: string | undefined
): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("order_batches")
    .update({
      status,
      done_at: new Date().toISOString(),
      done_by_initials: doneByInitials || null,
      remark: remark?.trim() || null,
    })
    .eq("id", id)
    .eq("status", "angefragt")
    .select("id");
  if (error) throw new Error(`Fehler beim Speichern: ${error.message}`);
  return (data ?? []).length > 0;
}
