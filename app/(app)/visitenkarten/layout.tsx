import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import "@/styles/visitenkarten.css";
import "@/styles/visitenkarten-admin.css";
import { requireAppAccess } from "@/lib/auth/app-access";
import { hasAdminRights } from "@/lib/auth/app-role";

/** Visitenkarten: nur CEO/Admin (App ist adminOnly und lässt sich nicht freischalten). */
export default async function VisitenkartenLayout({ children }: { children: ReactNode }) {
  const ctx = await requireAppAccess("visitenkarten");
  if (!hasAdminRights(ctx.role)) redirect("/?kein-zugriff=visitenkarten");
  return <>{children}</>;
}
