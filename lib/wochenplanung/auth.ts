import { appAccessOf } from "@/lib/auth/app-access";
import { hasAdminRights } from "@/lib/auth/app-role";
import { requireUser } from "@/lib/auth/roles";
import { ladePlanungsrolle } from "@/lib/data/wochenplanung";
import { PlanFehler } from "./fehler";
import type { PlanRecht } from "./rechte";

/** Rechte des angemeldeten Nutzers. Wirft ohne App-Zugriff oder wenn die Tabellen fehlen. */
export async function planRecht(): Promise<PlanRecht> {
  const ctx = await requireUser();
  if (!appAccessOf(ctx).includes("wochenplanung")) throw new PlanFehler("Kein Zugriff auf die Wochenplanung.");
  return { rolle: await ladePlanungsrolle(), istAdmin: hasAdminRights(ctx.role) };
}

/** Für Server Actions: bricht mit verständlicher Meldung ab, bevor die Datenbank ablehnt. */
export async function verlange(darf: (r: PlanRecht) => boolean, text: string): Promise<void> {
  if (!darf(await planRecht())) throw new PlanFehler(text);
}
