import Link from "next/link";
import { notFound } from "next/navigation";
import { getCommissionByNumber } from "@/lib/data/commissions";
import { getActiveEmployees, getCurrentEmployee } from "@/lib/data/employees";
import { getDocumentById } from "@/lib/data/documents";
import { OberflaecheForm } from "./OberflaecheForm";
import type { OberflaecheFormData } from "@/lib/types";

export default async function NewOberflaechePage({
  params,
  searchParams,
}: {
  params: Promise<{ nr: string }>;
  /** `?von=<id>`: Label kopieren – das neue Label startet mit dem Inhalt des Originals. */
  searchParams: Promise<{ von?: string }>;
}) {
  const { nr } = await params;
  const { von } = await searchParams;
  const [commission, employees, me, vorlage] = await Promise.all([
    getCommissionByNumber(nr),
    getActiveEmployees(),
    getCurrentEmployee(),
    von ? getDocumentById(von) : Promise.resolve(null),
  ]);
  if (!commission) notFound();
  // Kopie: Inhalt übernehmen, Datum und Mitarbeiter neu (Datum leer, Mitarbeiter = angemeldete Person).
  const kopie: OberflaecheFormData | undefined =
    vorlage?.document_type === "oberflaeche"
      ? { ...(vorlage.form_data as unknown as OberflaecheFormData), date: undefined, employeeInitials: "" }
      : undefined;

  return (
    <div style={{ padding: "40px 56px 80px", display: "flex", flexDirection: "column", gap: 32, maxWidth: 1240, margin: "0 auto", width: "100%" }}>
      <div>
        <Link
          href={`/personal/oberflaeche/${commission.no}`}
          style={{ fontFamily: "var(--font-mono)", fontSize: 11, letterSpacing: "0.18em", color: "var(--fg-muted)", textTransform: "uppercase", textDecoration: "none" }}
        >
          ← Archiv {commission.no}
        </Link>
        <span className="grb-eyebrow" style={{ display: "block", marginTop: 18 }}>
          Auftragsoberfläche (Muster)
        </span>
        <h1 className="grb-h-h1" style={{ marginTop: 6 }}>
          {kopie ? "Label kopieren" : "Auftragsoberfläche erstellen"}
        </h1>
        <p className="gd-lede" style={{ marginTop: 10 }}>
          {kopie
            ? <>Kopie eines bestehenden Labels der Kommission <strong>{commission.no}</strong>. Anpassen und als neues Label speichern – das Original bleibt unverändert.</>
            : <>Neues Oberflächen-Muster für die Kommission <strong>{commission.no}</strong>.</>}
        </p>
      </div>

      <OberflaecheForm
        commission={commission}
        initialData={kopie}
        employees={employees.map((e) => ({ initials: e.initials ?? e.kuerzel, name: e.name }))}
        currentInitials={me?.initials}
      />
    </div>
  );
}
