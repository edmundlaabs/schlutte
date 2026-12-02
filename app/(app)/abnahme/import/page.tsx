import { requireAppAccess } from "@/lib/auth/app-access";
import { ImportWizard } from "@/components/abnahme/ImportWizard";

export const metadata = { title: "Import" };

export default async function ImportPage() {
  const ctx = await requireAppAccess("abnahme");
  return (
    <>
      <header className="aus-head">
        <span className="aus-eyebrow">Abnahme</span>
        <h1 className="aus-h1">Positionsliste importieren</h1>
        <p className="aus-lede">
          Profacto-PDF „Einfache Positionsliste“ hochladen, Räume und Prüfpunkte prüfen, dann als
          Abnahmeprotokoll für die Baustelle anlegen.
        </p>
      </header>
      <ImportWizard
        mitarbeiter={{ id: ctx.employee?.id ?? null, name: ctx.employee?.name ?? ctx.email ?? "" }}
      />
    </>
  );
}
