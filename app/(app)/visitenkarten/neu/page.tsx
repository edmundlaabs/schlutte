import Link from "next/link";
import { ladeExterneAuswahl, ladeMitarbeiterAuswahl } from "@/lib/data/visitenkarten";
import { isBrandKey } from "@/lib/visitenkarten/brands";
import { NeueKarteFormular } from "@/components/visitenkarten/NeueKarteFormular";

export const dynamic = "force-dynamic";

export default async function NeueKarteSeite({ searchParams }: { searchParams: Promise<{ inhaber?: string; brand?: string }> }) {
  const s = await searchParams;
  const [mitarbeiter, externe] = await Promise.all([ladeMitarbeiterAuswahl(), ladeExterneAuswahl()]);
  return (
    <div className="m-page vka-seite">
      <Link href="/visitenkarten" className="vka-zurueck">
        ← Visitenkarten
      </Link>
      <div className="m-hero vka-kopf" style={{ marginTop: 14 }}>
        <div>
          <span className="grb-eyebrow">Visitenkarten</span>
          <h1 className="grb-h-h1 vka-titel">Neue Karte</h1>
          <p className="vka-lede">Je Person höchstens eine Karte je Brand. Logo, Schrift und Farben kommen aus dem Brand.</p>
        </div>
      </div>
      <NeueKarteFormular
        mitarbeiter={mitarbeiter}
        externe={externe}
        vorauswahl={{ inhaber: s.inhaber, brand: isBrandKey(s.brand) ? s.brand : undefined }}
      />
    </div>
  );
}
