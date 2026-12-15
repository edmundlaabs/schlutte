import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import "@/styles/mobile.css";
import { AppShell } from "@/components/shell/AppShell";
import { appAccessOf } from "@/lib/auth/app-access";
import { hasAdminRights } from "@/lib/auth/app-role";
import { getCurrentUserContext, roleLabel } from "@/lib/auth/roles";
import { getInboxCounts } from "@/lib/data/inbox-counts";
import { ladeBestaetigungen } from "@/lib/data/onboarding";
import { getReleasePopup } from "@/lib/data/release-notes";
import { ladeEigeneKarten } from "@/lib/data/visitenkarten-eigene";
import { bestaetigteVersion, hatOnboarding, mussZumOnboarding, neuerungenSeit, onboardingStatus, REGELN_VERSION } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

/** Gemeinsamer Rahmen: Benutzerdaten und freigeschaltete Apps werden hier serverseitig geladen. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  // Onboarding-Pflicht zuerst: Wer noch nicht abgeschlossen hat, sieht nichts von der Schlutte.
  // Nur Mitarbeiter mit Häkchen „Onboarding freigeschaltet“; Admin/CEO nie; fehlt die Tabelle (Migration) oder klemmt die Abfrage, wird niemand gesperrt.
  const onboarding = await ladeBestaetigungen(ctx.employee?.id);
  const freigeschaltet = ctx.employee?.onboarding_aktiv === true;
  const onboardingStand = onboardingStatus({ role: ctx.role, freigeschaltet, bestaetigungen: onboarding.liste });
  if (
    mussZumOnboarding({
      role: ctx.role,
      hatMitarbeiter: !!ctx.employee,
      verfuegbar: onboarding.verfuegbar,
      status: onboardingStand,
    })
  ) {
    redirect("/willkommen");
  }

  const [counts, release, karten] = await Promise.all([
    getInboxCounts(),
    getReleasePopup(ctx.userId),
    ladeEigeneKarten(ctx.employee?.id),
  ]);
  // Regeln geändert: Neuerungen-Popup statt Release-Popup (keine Sperre).
  const neuerung =
    onboarding.verfuegbar && onboardingStand === "neuerung"
      ? { version: REGELN_VERSION, neuerungen: neuerungenSeit(bestaetigteVersion(onboarding.liste)) }
      : null;
  const initials = ctx.employee?.initials || (ctx.email ? ctx.email.slice(0, 3).toUpperCase() : "USR");
  return (
    <AppShell
      user={{
        name: ctx.employee?.name || ctx.email || "Benutzer",
        initials,
        roleLabel: roleLabel(ctx.role),
        isAdmin: hasAdminRights(ctx.role),
        onboarding: hatOnboarding(ctx.role, freigeschaltet),
      }}
      allowedApps={appAccessOf(ctx)}
      finance={ctx.isFinance}
      counts={counts}
      release={neuerung ? null : release}
      neuerung={neuerung}
      karten={karten}
    >
      {children}
    </AppShell>
  );
}
