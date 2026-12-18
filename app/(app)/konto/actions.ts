"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUserContext } from "@/lib/auth/roles";
import { hasAdminRights } from "@/lib/auth/app-role";
import { appAccessOf } from "@/lib/auth/app-access";
import { createClient } from "@/lib/supabase/server";
import { naechsterVersand, pruefeEinstellung, slotText } from "@/lib/gerda/zeitplan";

export type EinstellungErgebnis = { ok: true; naechster: string | null } | { ok: false; error: string };

/**
 * Zeitplan der Gerda-Wochen-Mail speichern (1.27.0). Ein Mitarbeiter ändert nur die eigene Einstellung (und nur mit
 * Gerda-Zugriff), CEO/Admin jede. RLS prüft dasselbe noch einmal.
 */
export async function speichereGerdaMailEinstellungAction(
  employeeId: string,
  eingabe: { aktiv: boolean; wochentage: number[]; stunde: number }
): Promise<EinstellungErgebnis> {
  const ctx = await getCurrentUserContext();
  if (!ctx?.employee?.id) return { ok: false, error: "Bitte neu anmelden." };
  const admin = hasAdminRights(ctx.role);
  if (employeeId !== ctx.employee.id && !admin) return { ok: false, error: "Du kannst nur deine eigene Einstellung ändern." };
  if (employeeId === ctx.employee.id && !admin && !appAccessOf(ctx).includes("gerda")) return { ok: false, error: "Kein Zugriff auf Gerda." };
  const tage = [...new Set(eingabe.wochentage.map(Number))].sort();
  const fehler = pruefeEinstellung({ aktiv: Boolean(eingabe.aktiv), wochentage: tage, stunde: Number(eingabe.stunde) });
  if (fehler) return { ok: false, error: fehler };
  const supabase = await createClient();
  const r = await supabase.from("gerda_mail_einstellungen").upsert(
    {
      employee_id: employeeId,
      aktiv: Boolean(eingabe.aktiv),
      // Ausgeschaltet ohne Tage: bisherigen Standard behalten (die Datenbank verlangt mindestens einen Tag).
      wochentage: tage.length ? tage : [7],
      stunde: Number(eingabe.stunde),
      geaendert_von: ctx.employee.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "employee_id" }
  );
  if (r.error) return { ok: false, error: r.error.message };
  revalidatePath("/konto");
  revalidatePath("/admin/gerda-mails");
  const n = naechsterVersand({ aktiv: Boolean(eingabe.aktiv), wochentage: tage, stunde: Number(eingabe.stunde) }, new Date());
  return { ok: true, naechster: n ? slotText(n) : null };
}
