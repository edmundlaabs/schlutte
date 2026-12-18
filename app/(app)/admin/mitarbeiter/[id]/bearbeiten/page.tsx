import Link from "next/link";
import { notFound } from "next/navigation";
import { getEmployeeById } from "@/lib/data/employees";
import { EmployeeForm } from "../../EmployeeForm";
import { EmployeePassword } from "../../EmployeePassword";
import { GerdaPersonWahl } from "@/components/gerda/GerdaPersonWahl";
import { vorschlagGerdaPerson } from "@/lib/gerda/person";
import { createAdminClient } from "@/lib/supabase/admin";
import "../../../updates/updates.css";
import "@/styles/gerda-mail.css";

/** 1.27.0: Gerda-Person des Mitarbeiters samt Vorschlag per Vorname (null = Spalte/Tabelle fehlt noch). */
async function ladeGerdaZuordnung(id: string, name: string) {
  try {
    const admin = createAdminClient();
    const [p, e] = await Promise.all([
      admin.from("gerda_persons").select("name").order("name"),
      admin.from("employees").select("id, gerda_person"),
    ]);
    if (p.error || e.error) return null;
    const aktuell = (e.data ?? []).find((x) => x.id === id)?.gerda_person as string | null ?? null;
    const belegt = new Set((e.data ?? []).filter((x) => x.id !== id && x.gerda_person).map((x) => x.gerda_person as string));
    const personen = (p.data ?? []).map((x) => x.name as string);
    return { aktuell, personen, vorschlag: aktuell ? null : vorschlagGerdaPerson(name, personen, belegt) };
  } catch {
    return null;
  }
}

export default async function BearbeitenMitarbeiterPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const employee = await getEmployeeById(id);
  if (!employee) notFound();
  const gerda = await ladeGerdaZuordnung(id, employee.name);

  return (
    <div
      style={{
        padding: "40px 56px 80px",
        maxWidth: 760,
        margin: "0 auto",
        width: "100%",
      }}
    >
      <Link
        href="/admin/mitarbeiter"
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: 11,
          letterSpacing: "0.18em",
          color: "var(--fg-muted)",
          textTransform: "uppercase",
          textDecoration: "none",
        }}
      >
        ← Mitarbeiter
      </Link>
      <span className="grb-eyebrow" style={{ display: "block", marginTop: 18 }}>
        Mitarbeiterverwaltung
      </span>
      <h1 className="grb-h-h1" style={{ marginTop: 6 }}>
        {employee.name} bearbeiten
      </h1>
      <p
        style={{
          fontFamily: "var(--font-sans)",
          fontSize: 14,
          color: "var(--fg-muted)",
          marginTop: 8,
          marginBottom: 32,
        }}
      >
        Kürzel: <strong>{employee.initials}</strong>
      </p>
      <EmployeeForm employee={employee} />
      <EmployeePassword employeeId={employee.id!} email={employee.email} />
      {gerda && (
        <section className="gwm-konto" aria-label="Gerda">
          <span className="grb-eyebrow">Gerda</span>
          <p>Gerda kennt nur Vornamen. Die Zuordnung braucht es für „In Gerda übertragen“ (Abnahme) und die Wochen-Mail.</p>
          <GerdaPersonWahl employeeId={employee.id!} aktuell={gerda.aktuell} vorschlag={gerda.vorschlag} personen={gerda.personen} />
        </section>
      )}
    </div>
  );
}
