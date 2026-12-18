import { redirect } from "next/navigation";
import { getCurrentUserContext } from "@/lib/auth/roles";
import { hasAdminRights } from "@/lib/auth/app-role";
import { createAdminClient } from "@/lib/supabase/admin";
import { absenderUpdates, mailUmleitung } from "@/lib/mail/send";
import { ladeWochenEmpfaenger } from "@/lib/data/gerda-mail";
import { mailAdresse, type Ausloeser, type VersandStatus } from "@/lib/gerda/versand";
import { einstellungText, naechsterVersand, slotText } from "@/lib/gerda/zeitplan";
import { vorschlagGerdaPerson } from "@/lib/gerda/person";
import { GerdaMailsClient, type HistorieZeile, type MitarbeiterZeile } from "./GerdaMailsClient";
import "../updates/updates.css";
import "@/styles/gerda-mail.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gerda-Mails — Admin" };

/** Wochen-Mails mit den offenen Gerda-Aufgaben: Historie, Inhalt, Jetzt/Erneut senden, Einstellungen aller Mitarbeiter. */
export default async function GerdaMailsPage({ searchParams }: { searchParams: Promise<{ reiter?: string; status?: string }> }) {
  const ctx = await getCurrentUserContext();
  if (!ctx || !hasAdminRights(ctx.role)) redirect("/");
  const sp = await searchParams;

  let fehlerText: string | null = null;
  let historie: HistorieZeile[] = [];
  let mitarbeiter: MitarbeiterZeile[] = [];
  let personen: string[] = [];
  let letzterLauf: { slot: string; faellig: number; gesendet: number; fehler: number } | null = null;
  try {
    const admin = createAdminClient();
    const [v, p, l, empfaenger] = await Promise.all([
      admin.from("gerda_mail_versand").select("id, employee_id, email, slot, ausloeser, anzahl_aufgaben, status, fehler, umgeleitet_an, created_at, betreff").order("created_at", { ascending: false }).limit(500),
      admin.from("gerda_persons").select("name, active").order("name"),
      admin.from("gerda_mail_laeufe").select("slot, faellig, gesendet, fehler").order("slot", { ascending: false }).limit(1),
      ladeWochenEmpfaenger(admin),
    ]);
    if (v.error) throw new Error(v.error.message);
    if (p.error) throw new Error(p.error.message);
    personen = (p.data ?? []).map((x) => x.name as string);
    const namen = new Map(empfaenger.map((e) => [e.employeeId, e.name]));
    historie = (v.data ?? []).map((z) => ({
      id: z.id as string,
      employeeId: (z.employee_id as string | null) ?? null,
      name: namen.get(z.employee_id as string) ?? "(gelöscht)",
      email: (z.email as string | null) ?? null,
      zeit: z.created_at as string,
      slot: z.slot as string,
      ausloeser: z.ausloeser as Ausloeser,
      anzahl: Number(z.anzahl_aufgaben ?? 0),
      status: z.status as VersandStatus,
      fehler: (z.fehler as string | null) ?? null,
      umgeleitetAn: (z.umgeleitet_an as string | null) ?? null,
      hatInhalt: Boolean(z.betreff),
    }));
    letzterLauf = l.data?.[0] ? { slot: l.data[0].slot as string, faellig: Number(l.data[0].faellig), gesendet: Number(l.data[0].gesendet), fehler: Number(l.data[0].fehler) } : null;
    const belegt = new Set(empfaenger.map((e) => e.gerdaPerson).filter((x): x is string => Boolean(x)));
    const jetzt = new Date();
    mitarbeiter = empfaenger
      .filter((e) => e.aktiv || e.gerdaPerson)
      .map((e) => {
        const n = naechsterVersand(e.einstellung, jetzt);
        return {
          employeeId: e.employeeId,
          name: e.name,
          email: mailAdresse(e.email),
          aktiv: e.aktiv,
          gerdaZugriff: e.gerdaZugriff,
          gerdaPerson: e.gerdaPerson,
          vorschlag: e.gerdaPerson ? null : vorschlagGerdaPerson(e.name, personen, belegt),
          einstellung: e.einstellung,
          einstellungText: einstellungText(e.einstellung),
          naechster: n ? slotText(n) : null,
        };
      })
      .sort((a, b) => Number(Boolean(b.gerdaPerson)) - Number(Boolean(a.gerdaPerson)) || Number(b.gerdaZugriff) - Number(a.gerdaZugriff) || a.name.localeCompare(b.name, "de"));
  } catch (e) {
    fehlerText = e instanceof Error ? e.message : "Laden fehlgeschlagen.";
  }

  return (
    <div className="upd-seite m-page">
      <header className="upd-kopf">
        <span className="grb-eyebrow">Admin</span>
        <h1 className="grb-h-h1">Gerda-Mails</h1>
        <p>Wochenübersicht der offenen Gerda-Aufgaben je Mitarbeiter. Standard: sonntags 11 Uhr; jeder stellt es unter „Mein Konto“ selbst ein.</p>
      </header>
      {fehlerText ? (
        <p className="upd-hinweis is-warn">Konnte nicht geladen werden: {fehlerText}</p>
      ) : (
        <GerdaMailsClient
          startReiter={sp.reiter === "einstellungen" ? "einstellungen" : "historie"}
          startStatus={sp.status ?? ""}
          historie={historie}
          mitarbeiter={mitarbeiter}
          personen={personen}
          absender={absenderUpdates()}
          resendKonfiguriert={Boolean(process.env.RESEND_API_KEY)}
          umleitung={mailUmleitung()}
          letzterLauf={letzterLauf}
        />
      )}
    </div>
  );
}
