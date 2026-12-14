import Link from "next/link";
import type { GuthabenStand } from "@/lib/visu/einstellungen";

const usd = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "USD" });

/** Hinweis, wenn das geschätzte Higgsfield-Guthaben unter die eingestellte Schwelle fällt (Standard 20 %). */
export function GuthabenHinweis({ stand, schwelle, admin }: { stand: GuthabenStand | null; schwelle: number; admin: boolean }) {
  if (!stand?.warnung) return null;
  return (
    <div className="aus-note is-warn visu-guthaben" role="status">
      <div className="aus-note-body">
        <p className="aus-note-title">Higgsfield-Guthaben fast aufgebraucht</p>
        <p>
          Geschätzt noch {usd(stand.rest)} von {usd(stand.aufgeladen)} ({Math.round(stand.prozent)} %, Warnung unter {schwelle} %).
          {" "}Bitte in der Higgsfield-Console aufladen{admin ? <> und den neuen Betrag unter <Link href="/visu/einstellungen">Einstellungen</Link> eintragen</> : " (CEO/Admin)"}.
        </p>
      </div>
    </div>
  );
}
