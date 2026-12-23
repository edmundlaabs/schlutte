import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/auslagen.css";
import "@/styles/urlaub.css";
import { requireAppAccess } from "@/lib/auth/app-access";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Wochenplanung — Schlutte", template: "%s — Wochenplanung" },
  description: "Personen, Maschinen und beide Werke planen.",
};

export default async function WochenplanungLayout({ children }: { children: ReactNode }) {
  await requireAppAccess("wochenplanung");
  return (
    <div className="aus urlaub">
      <main className="aus-main">{children}</main>
    </div>
  );
}
