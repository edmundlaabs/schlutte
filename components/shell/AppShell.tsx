import { Suspense } from "react";
import type { ReactNode } from "react";
import { ShellHeader, type ShellUser } from "@/components/shell/ShellHeader";
import { InstallHint } from "@/components/install/InstallHint";
import { InstallSheet } from "@/components/install/InstallSheet";
import { ShellProvider } from "@/components/shell/ShellProvider";
import { ReleasePopup } from "@/components/shell/ReleasePopup";
import { NeuerungenPopup } from "@/components/onboarding/NeuerungenPopup";
import type { RegelNeuerung } from "@/lib/onboarding/typen";
import type { InboxCounts } from "@/lib/inbox/counts";
import type { ReleasePopupData } from "@/lib/data/release-notes";
import { SubNav } from "@/components/shell/SubNav";
import { appsByGroup, type AppKey } from "@/lib/apps";
import type { EigeneKarte } from "@/lib/data/visitenkarten-eigene";
import "@/styles/shell.css";

/**
 * Gemeinsamer Rahmen aller Seiten: Zeile 1 (Logo, App-Wechsler, Breadcrumb, Feedback, Avatar-Menü),
 * Zeile 2 (Tabs der aktuellen App), mobil Tab-Leiste unten.
 * Benutzerdaten kommen serverseitig vom Layout; hier nur Darstellung.
 */
export function AppShell({
  user,
  allowedApps,
  finance,
  counts,
  release,
  neuerung = null,
  karten = [],
  children,
}: {
  user: ShellUser;
  allowedApps: readonly AppKey[];
  finance: boolean;
  counts: InboxCounts;
  release: ReleasePopupData | null;
  /** Neuerungen der Regeln (Onboarding); hat Vorrang vor dem Release-Popup. */
  neuerung?: { version: string; neuerungen: RegelNeuerung[] } | null;
  karten?: EigeneKarte[];
  children: ReactNode;
}) {
  const groups = appsByGroup(allowedApps, user.isAdmin).map((group) => ({
    key: group.key,
    title: group.title,
    apps: group.apps.map((app) => ({
      key: app.key,
      title: app.title,
      href: app.href,
      live: app.live,
      icon: app.icon,
    })),
  }));

  return (
    <ShellProvider initialCounts={counts} poll={finance}>
    <div className="grb shell">
      <ShellHeader user={user} groups={groups} karten={karten} />
      <Suspense fallback={null}><SubNav variant="top" finance={finance} isAdmin={user.isAdmin} /></Suspense>
      <InstallHint />
      <div className="shell-content">{children}</div>
      <Suspense fallback={null}><SubNav variant="tabs" finance={finance} isAdmin={user.isAdmin} /></Suspense>
      <InstallSheet />
      {neuerung ? (
        <NeuerungenPopup version={neuerung.version} neuerungen={neuerung.neuerungen} />
      ) : (
        release && <ReleasePopup data={release} isAdmin={user.isAdmin} />
      )}
    </div>
    </ShellProvider>
  );
}
