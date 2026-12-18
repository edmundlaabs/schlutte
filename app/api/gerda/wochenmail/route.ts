import { NextResponse } from "next/server";
import { cronErlaubt, geheimnisAusHeadern } from "@/lib/gerda/cron-auth";
import { fuehreLaufAus } from "@/lib/gerda/versand";
import { slotVon } from "@/lib/gerda/zeitplan";
import { gerdaMailDeps, ladeWochenEmpfaenger, schreibeLauf } from "@/lib/data/gerda-mail";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Stündlicher Lauf der Gerda-Wochen-Mail (1.27.0). Aufruf nur mit CRON_SECRET (Header, konstantzeitig geprüft):
 * Vercel Cron sendet GET mit `Authorization: Bearer …`, pg_net POST mit demselben Header oder `x-cron-secret`.
 * Ermittelt die aktuelle volle Stunde (Europe/Berlin) und verschickt an alle, deren Einstellung passt.
 * Verpasste Läufe werden nicht nachgeholt; ein zweiter Lauf im selben Slot verschickt nichts doppelt.
 */
async function lauf(request: Request) {
  if (!cronErlaubt(geheimnisAusHeadern(request.headers))) {
    return NextResponse.json({ error: "Nicht berechtigt." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const jetzt = new Date();
  const slot = slotVon(jetzt);
  try {
    const admin = createAdminClient();
    const empfaenger = await ladeWochenEmpfaenger(admin);
    const r = await fuehreLaufAus(empfaenger, { slot, jetzt, deps: gerdaMailDeps(admin) });
    const zaehler = await schreibeLauf(slot, r.faellig, admin);
    return NextResponse.json({ slot: slot.toISOString(), faellig: r.faellig, ...zaehler, ergebnisse: r.ergebnisse }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("Gerda-Wochen-Mail:", e);
    return NextResponse.json({ slot: slot.toISOString(), error: e instanceof Error ? e.message : "Fehler" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

export const GET = lauf;
export const POST = lauf;
