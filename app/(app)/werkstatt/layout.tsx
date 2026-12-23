import type { ReactNode } from "react";
import { requireAppAccess } from "@/lib/auth/app-access";

/** Zugriff auf die Werkstatt samt allen Unterseiten nur mit Freischaltung. Die Datenbank prüft zusätzlich (RLS). */
export default async function WerkstattLayout({ children }: { children: ReactNode }) {
  await requireAppAccess("werkstatt");
  return <>{children}</>;
}
