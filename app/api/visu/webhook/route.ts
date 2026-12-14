import { after, NextResponse } from "next/server";
import { pruefeWebhook } from "@/lib/visu/higgsfield";
import { verarbeiteWebhook } from "@/lib/data/visu-rechnen";

/**
 * Webhook von Higgsfield (Endzustand eines Auftrags). Signatur nach „Standard Webhooks“ mit HF_WEBHOOK_SECRET.
 * Antwortet sofort (Anbieter wartet höchstens 10 s); Herunterladen und Speichern laufen danach per after().
 */
export const maxDuration = 60;

export async function POST(req: Request) {
  const secret = (process.env.HF_WEBHOOK_SECRET ?? process.env.HIGGSFIELD_WEBHOOK_SECRET)?.trim();
  if (!secret) return NextResponse.json({ error: "nicht eingerichtet" }, { status: 503 });
  const body = await req.text();
  const ok = pruefeWebhook(secret, {
    id: req.headers.get("webhook-id"),
    timestamp: req.headers.get("webhook-timestamp"),
    signatur: req.headers.get("webhook-signature"),
  }, body);
  if (!ok) return NextResponse.json({ error: "Signatur ungültig" }, { status: 401 });
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "kein JSON" }, { status: 400 });
  }
  after(async () => {
    try {
      await verarbeiteWebhook(json);
    } catch (e) {
      console.error("[visu] Webhook-Verarbeitung fehlgeschlagen", e instanceof Error ? e.message : e);
    }
  });
  return NextResponse.json({ ok: true });
}
