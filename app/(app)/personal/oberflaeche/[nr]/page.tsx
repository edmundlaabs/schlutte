import Link from "next/link";
import { notFound } from "next/navigation";
import { getCommissionByNumber } from "@/lib/data/commissions";
import { getOberflaecheArchiv } from "@/lib/data/documents";
import { Icon } from "@/components/ui/Icon";
import { OberflaecheArchiv } from "./OberflaecheArchiv";

/** Archiv aller Auftragsoberflächen-Labels einer Kommission: ansehen, kopieren, gemeinsam drucken. */
export default async function OberflaecheArchivPage({
  params,
}: {
  params: Promise<{ nr: string }>;
}) {
  const { nr } = await params;
  const [commission, eintraege] = await Promise.all([getCommissionByNumber(nr), getOberflaecheArchiv(nr)]);
  if (!commission) notFound();

  return (
    <div
      className="m-page"
      style={{ padding: "40px 56px 120px", display: "flex", flexDirection: "column", gap: 32, maxWidth: 1240, margin: "0 auto", width: "100%" }}
    >
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <Link
            href="/personal/oberflaeche"
            style={{ fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.18em", color: "var(--fg-muted)", textTransform: "uppercase", textDecoration: "none" }}
          >
            ← Kommission wählen
          </Link>
          <span className="grb-eyebrow" style={{ display: "block", marginTop: 18 }}>
            Auftragsoberfläche · Archiv
          </span>
          <h1 className="grb-h-h1" style={{ marginTop: 6 }}>
            Kommission {commission.no}
          </h1>
          <p className="gd-lede" style={{ marginTop: 10 }}>
            {commission.client}
            {commission.project ? ` · ${commission.project}` : ""}. Alle erstellten Labels – kopieren, auswählen und gemeinsam drucken (2 je A4-Blatt).
          </p>
        </div>
        <Link href={`/personal/oberflaeche/${commission.no}/neu`} className="grb-btn grb-btn-primary">
          <Icon name="plus" size={14} /> Neues Label
        </Link>
      </div>

      <OberflaecheArchiv commissionNo={commission.no} eintraege={eintraege} />
    </div>
  );
}
