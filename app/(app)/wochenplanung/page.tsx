import Link from "next/link";
import { NichtEingerichtetHinweis } from "@/components/wochenplanung/NichtEingerichtet";
import { planRecht } from "@/lib/wochenplanung/auth";
import { NichtEingerichtet } from "@/lib/wochenplanung/fehler";
import { siehtEinstellungen, type PlanRecht } from "@/lib/wochenplanung/rechte";
import { ROLLEN_TEXT } from "@/lib/wochenplanung/typen";

export default async function WochenplanungPage() {
  let recht: PlanRecht | null = null;
  try {
    recht = await planRecht();
  } catch (e) {
    if (!(e instanceof NichtEingerichtet)) throw e;
  }
  return (
    <>
      <header className="aus-head">
        <h1 className="aus-h1">Wochenplanung</h1>
        <p className="aus-lede">Das Modul ist im Aufbau. Aufträge und Wochenplan folgen in den nächsten Schritten.</p>
      </header>
      {!recht ? <NichtEingerichtetHinweis /> : (
        <section className="aus-section">
          <p>Deine Planungsrolle: {recht.rolle ? ROLLEN_TEXT[recht.rolle] : "keine"}</p>
          {siehtEinstellungen(recht) && (
            <div className="aus-row">
              <Link href="/wochenplanung/einstellungen" className="aus-btn aus-btn-secondary">Einstellungen</Link>
            </div>
          )}
        </section>
      )}
    </>
  );
}
