import { redirect } from "next/navigation";
import { getCurrentUserContext } from "@/lib/auth/roles";
import { isSyntheticLoginEmail } from "@/lib/auth/login-email";
import { absenderUpdates, istEmail, mailUmleitung } from "@/lib/mail/send";
import { STANDARD_BASIS_URL } from "@/lib/abnahme/public-token";
import { CHANGELOG } from "@/lib/changelog";
import { STANDARD_EINLEITUNG, punkteFuer, standardAuswahl, standardBetreff, versionenFuerAuswahl } from "@/lib/updates/entwurf";
import { ermittleEmpfaenger } from "@/lib/updates/empfaenger";
import { darfUpdatesSenden } from "@/lib/updates/versand";
import { ladeMitarbeiterFuerVersand, ladeVerlauf, versendeteVersionen } from "@/lib/data/update-mailings";
import { UpdatesClient } from "./UpdatesClient";
import "./updates.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Update-Mails — Admin" };

/** Update-Mails an alle Mitarbeiter: Entwurf, Vorschau, Testmail, Versand, Verlauf. Nur CEO/Admin (Layout + hier + Actions + RLS). */
export default async function UpdatesPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx || !darfUpdatesSenden(ctx.role)) redirect("/");

  const [{ mailings, tabelleFehlt }, mitarbeiter] = await Promise.all([ladeVerlauf(), ladeMitarbeiterFuerVersand()]);
  const versionen = versionenFuerAuswahl(CHANGELOG);
  const auswahl = standardAuswahl(versionen, versendeteVersionen(mailings));
  const { empfaenger, ausgeschlossen } = ermittleEmpfaenger(mitarbeiter);
  const eigene = (ctx.employee?.email ?? ctx.email ?? "").trim();
  const eigeneEmail = eigene && istEmail(eigene) && !isSyntheticLoginEmail(eigene) ? eigene : null;

  return (
    <div className="upd-seite m-page">
      <header className="upd-kopf">
        <span className="grb-eyebrow">Admin</span>
        <h1 className="grb-h-h1">Update-Mails</h1>
        <p>Kurze Info an alle Mitarbeiter, was sich in der Schlutte geändert hat. Es geht nur etwas raus, wenn du es hier auslöst.</p>
      </header>
      <UpdatesClient
        versionen={versionen}
        startAuswahl={auswahl}
        startPunkte={punkteFuer(versionen, auswahl)}
        startBetreff={standardBetreff()}
        startEinleitung={STANDARD_EINLEITUNG}
        absenderName={ctx.employee?.name?.trim() || "Grabner Design"}
        absenderAdresse={absenderUpdates()}
        resendKonfiguriert={Boolean(process.env.RESEND_API_KEY)}
        umleitung={mailUmleitung()}
        eigeneEmail={eigeneEmail}
        basisUrl={process.env.NEXT_PUBLIC_PUBLIC_BASE_URL?.trim() || STANDARD_BASIS_URL}
        empfaenger={empfaenger}
        ausgeschlossen={ausgeschlossen}
        mailings={mailings}
        tabelleFehlt={tabelleFehlt}
      />
    </div>
  );
}
