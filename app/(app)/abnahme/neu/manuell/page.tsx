import { requireAppAccess } from "@/lib/auth/app-access";
import { getActiveEmployees } from "@/lib/data/employees";
import { ProtokollEditor } from "@/components/abnahme/ProtokollEditor";

export const metadata = { title: "Protokoll erfassen" };

export default async function ManuellPage() {
  const ctx = await requireAppAccess("abnahme");
  let mitarbeiterListe: { id: string; name: string }[] = [];
  try {
    mitarbeiterListe = (await getActiveEmployees()).filter((e) => e.id && e.is_active !== false).map((e) => ({ id: e.id as string, name: e.name }));
  } catch {
    /* Auswahl bleibt dann beim angemeldeten Nutzer */
  }
  return (
    <>
      <header className="aus-head">
        <span className="aus-eyebrow">Abnahme · Neues Protokoll</span>
        <h1 className="aus-h1">Protokoll manuell erfassen</h1>
        <p className="aus-lede">
          Kunde und Kommission wählen und anlegen. Räume, Positionen und Prüfpunkte entstehen danach direkt in der Begehung.
          Eingaben bleiben auf diesem Gerät zwischengespeichert, bis das Protokoll angelegt oder verworfen wird.
        </p>
      </header>
      <ProtokollEditor
        mitarbeiterListe={mitarbeiterListe}
        mitarbeiter={{ id: ctx.employee?.id ?? null, name: ctx.employee?.name ?? ctx.email ?? "" }}
        nutzerKey={ctx.employee?.id ?? ctx.userId}
      />
    </>
  );
}
