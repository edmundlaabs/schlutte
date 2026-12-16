import Link from "next/link";
import { isSyntheticLoginEmail } from "@/lib/auth/login-email";
import { getEmployees } from "@/lib/data/employees";
import { getLoginEmails } from "@/lib/data/auth-admin";
import { Icon } from "@/components/ui/Icon";
import { isFinanceRole, roleLabel } from "@/lib/auth/app-role";
import { hasAdminRights } from "@/lib/auth/app-role";
import { GRANTABLE_APP_KEYS, appTitle, resolveAppAccess } from "@/lib/apps";
import { getPendingEmployeeIds } from "@/lib/data/registration";
import { EmployeeActions } from "./EmployeeActions";
import { mitarbeiterHinweise } from "@/lib/mitarbeiter-name";
import { ladeAlleBestaetigungen } from "@/lib/data/onboarding";
import { adminOnboardingAnzeige } from "@/lib/onboarding";
import { formatDate } from "@/lib/utils";

const chipStil = (farbe: string, gefuellt = false) =>
  ({
    display: "inline-block",
    padding: "2px 8px",
    border: `1px solid ${farbe}`,
    borderRadius: 999,
    background: gefuellt ? farbe : "transparent",
    color: gefuellt ? "var(--fg-inverse)" : farbe,
    fontFamily: "var(--font-mono)",
    fontSize: 10,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
    // Darf umbrechen („Onboarding“ / Datum), sonst wird die Tabelle breiter als die Seite.
    lineHeight: 1.35,
    textAlign: "center",
  }) as const;

export default async function MitarbeiterPage() {
  const employees = await getEmployees();
  const pendingIds = await getPendingEmployeeIds();
  const onboarding = await ladeAlleBestaetigungen();

  // Login-Status je Mitarbeiter (per E-Mail). Bei fehlender Konfiguration null → Status unbekannt.
  let loginEmails: Set<string> | null = null;
  try {
    loginEmails = await getLoginEmails();
  } catch {
    loginEmails = null;
  }

  return (
    <div
      className="m-page"
      style={{
        padding: "40px 56px 80px",
        // 1280 statt 1100: die Tabelle hat seit 1.23.0 eine Spalte „Onboarding“ und lief schon vorher knapp über.
        maxWidth: 1280,
        margin: "0 auto",
        width: "100%",
      }}
    >
      {/* Header */}
      <div
        className="m-hero"
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 16,
          marginBottom: 32,
          paddingBottom: 18,
          borderBottom: "1px solid var(--fg)",
        }}
      >
        <div>
          <span className="grb-eyebrow">Verwaltung</span>
          <h1
            className="grb-h-h1"
            style={{ marginTop: 6, fontSize: 40, letterSpacing: "-0.02em" }}
          >
            Mitarbeiter
          </h1>
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: 14,
              color: "var(--fg-muted)",
              marginTop: 6,
            }}
          >
            Kürzel, Zugangsdaten und Status verwalten. Inaktive Mitarbeiter
            erscheinen nicht mehr in Auswahlfeldern.
          </p>
          {!onboarding.verfuegbar && (
            <p style={{ fontFamily: "var(--font-sans)", fontSize: 13, color: "var(--accent)", marginTop: 6 }}>
              Onboarding: Datenbank-Migration 20261217_onboarding.sql fehlt noch – bis dahin ist niemand gesperrt.
            </p>
          )}
        </div>
        <div className="m-btnrow" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a href="/print/app-aushang" target="_blank" rel="noreferrer" className="grb-btn">
            Aushang „Schlutte aufs Handy“
          </a>
          <Link href="/admin/zugaenge" className="grb-btn">
            Zugänge (App-Matrix)
          </Link>
          <Link href="/admin/mitarbeiter/neu" className="grb-btn grb-btn-primary">
            <Icon name="plus" size={14} /> Neuer Mitarbeiter
          </Link>
        </div>
      </div>

      {/* Tabelle */}
      {employees.length === 0 ? (
        <div
          style={{
            border: "1px dashed var(--border-strong)",
            padding: "32px 28px",
            fontFamily: "var(--font-sans)",
            fontSize: 14,
            color: "var(--fg-muted)",
            textAlign: "center",
          }}
        >
          Noch keine Mitarbeiter angelegt.
        </div>
      ) : (
        <table className="grb-table">
          <thead>
            <tr>
              <th style={{ width: 60 }}>Kürzel</th>
              <th>Name</th>
              <th>E-Mail</th>
              <th>Login</th>
              <th>Apps</th>
              <th>Status</th>
              <th style={{ width: 120 }}>Onboarding</th>
              <th>Rolle</th>
              <th>Angelegt</th>
              <th style={{ textAlign: "right" }}>Aktionen</th>
            </tr>
          </thead>
          <tbody>
            {employees.map((emp) => (
              <tr
                key={emp.id}
                style={emp.is_active === false && !pendingIds.has(emp.id!) ? { opacity: 0.5 } : undefined}
              >
                <td>
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 13,
                      fontWeight: 600,
                      letterSpacing: "0.12em",
                      color: "var(--accent)",
                    }}
                  >
                    {emp.initials}
                  </span>
                </td>
                <td style={{ fontWeight: 500 }}>
                  {emp.name}
                  {mitarbeiterHinweise(emp, isSyntheticLoginEmail(emp.email)).map((h) => (
                    <span
                      key={h}
                      title="Bitte im Mitarbeiter-Datensatz ergänzen (wird für Abnahmeprotokoll und Versand gebraucht)"
                      style={{
                        display: "inline-block",
                        marginLeft: 8,
                        padding: "1px 8px",
                        border: "1px solid var(--accent)",
                        borderRadius: 999,
                        fontFamily: "var(--font-mono)",
                        fontSize: 10,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        color: "var(--accent)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {h}
                    </span>
                  ))}
                </td>
                <td
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: 12,
                    color: "var(--fg-muted)",
                  }}
                >
                  {isSyntheticLoginEmail(emp.email) ? "Anmeldung per Name" : emp.email || "—"}
                </td>
                <td>
                  {loginEmails === null ? (
                    <span
                      title="Login-Status nicht verfügbar (Service-Role-Key fehlt)"
                      style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--fg-subtle)" }}
                    >
                      ?
                    </span>
                  ) : emp.email && loginEmails.has(emp.email.toLowerCase()) ? (
                    <span
                      title="Login vorhanden"
                      style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--accent)" }}
                    >
                      ✓ Login
                    </span>
                  ) : (
                    <span
                      title="Kein Login — beim Passwort-Setzen wird einer angelegt"
                      style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--fg-subtle)" }}
                    >
                      —
                    </span>
                  )}
                </td>
                <td>
                  {(() => {
                    const apps = resolveAppAccess(emp.app_access, hasAdminRights(emp.app_role));
                    return (
                      <span
                        title={apps.length ? apps.map(appTitle).join(", ") : "Keine App freigeschaltet"}
                        style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: apps.length ? "var(--fg)" : "var(--fg-subtle)" }}
                      >
                        {apps.length >= GRANTABLE_APP_KEYS.length ? "Alle" : `${apps.length}/${GRANTABLE_APP_KEYS.length}`}
                      </span>
                    );
                  })()}
                </td>
                <td>
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 10,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                      color: pendingIds.has(emp.id!) ? "var(--accent)" : emp.is_active !== false ? "var(--fg)" : "var(--fg-subtle)",
                      fontWeight: pendingIds.has(emp.id!) ? 700 : undefined,
                    }}
                  >
                    {pendingIds.has(emp.id!) ? "Wartet auf Freigabe" : emp.is_active !== false ? "Aktiv" : "Inaktiv"}
                  </span>
                </td>
                <td>
                  {(() => {
                    const o = adminOnboardingAnzeige({
                      role: emp.app_role ?? "mitarbeiter",
                      aktiv: emp.is_active !== false,
                      freigeschaltet: emp.onboarding_aktiv === true,
                      bereiche: emp.bereiche,
                      themen: emp.onboarding_themen,
                      bestaetigungen: onboarding.jeMitarbeiter.get(emp.id!) ?? [],
                      verfuegbar: onboarding.verfuegbar,
                    });
                    return (
                      <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 4, maxWidth: 120 }}>
                        {o.chip === "aus" && (
                          <span style={{ color: "var(--fg-subtle)", fontFamily: "var(--font-mono)", fontSize: 11 }} title="Onboarding nicht freigeschaltet – im Mitarbeiter-Formular freischalten">
                            aus
                          </span>
                        )}
                        {o.chip === "offen" && <span style={chipStil("var(--gd-danger)")}>Onboarding offen</span>}
                        {o.chip === "neuerung" && <span style={chipStil("var(--accent)")}>Neuerung offen</span>}
                        {o.chip === "abgeschlossen" && (
                          <span style={chipStil("var(--fg-muted)")} title="Onboarding abgeschlossen am">
                            Onboarding {formatDate(o.abgeschlossenAm)}
                          </span>
                        )}
                        {o.bereichFehlt && (
                          <span style={chipStil("var(--accent)")} title="Im Mitarbeiter-Formular unter „Bereiche“ zuordnen">
                            Bereich fehlt
                          </span>
                        )}
                        {!o.chip && !o.bereichFehlt && <span style={{ color: "var(--fg-subtle)", fontSize: 12 }}>—</span>}
                      </span>
                    );
                  })()}
                </td>
                <td>
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 10,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                      color: isFinanceRole(emp.app_role) ? "var(--accent)" : "var(--fg-muted)",
                    }}
                  >
                    {roleLabel(emp.app_role)}
                  </span>
                </td>
                <td className="mono" style={{ color: "var(--fg-muted)" }}>
                  {emp.created_at}
                </td>
                <td style={{ textAlign: "right" }}>
                  <EmployeeActions
                    id={emp.id!}
                    isActive={emp.is_active !== false}
                    name={emp.name}
                    pending={pendingIds.has(emp.id!)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

    </div>
  );
}
