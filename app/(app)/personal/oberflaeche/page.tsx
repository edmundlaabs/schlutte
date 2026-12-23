import Link from "next/link";
import { getCommissions } from "@/lib/data/commissions";
import { appAccessOf } from "@/lib/auth/app-access";
import { getCurrentUserContext } from "@/lib/auth/roles";
import { CommissionSelect } from "@/components/commission/CommissionSelect";

export default async function CreateOberflaecheSelectPage() {
  const [commissions, ctx] = await Promise.all([getCommissions(), getCurrentUserContext()]);
  const darfAnlegen = appAccessOf(ctx).includes("werkstatt");

  return (
    <div
      style={{
        padding: "40px 56px 80px",
        display: "flex",
        flexDirection: "column",
        gap: 32,
        maxWidth: 960,
        margin: "0 auto",
        width: "100%",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <Link
            href="/personal"
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 11,
              letterSpacing: "0.18em",
              color: "var(--fg-muted)",
              textTransform: "uppercase",
              textDecoration: "none",
            }}
          >
            ← Vorlagen
          </Link>
          <span className="grb-eyebrow" style={{ display: "block", marginTop: 18 }}>
            Auftragsoberfläche
          </span>
          <h1 className="grb-h-h1" style={{ marginTop: 6 }}>
            Kommission auswählen
          </h1>
          <p className="gd-lede" style={{ marginTop: 10 }}>
            Zu welcher Kommission? Dort siehst du alle bisherigen Labels, kannst sie kopieren, neue anlegen und mehrere gemeinsam drucken.
          </p>
        </div>
      </div>

      <CommissionSelect commissions={commissions} documentType="oberflaeche" formBase="/personal/oberflaeche" formSuffix="" darfAnlegen={darfAnlegen} />
    </div>
  );
}
