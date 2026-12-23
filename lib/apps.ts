/**
 * App-Register des Intranets — eine App je Hub-Kachel.
 * Reine Daten ohne Server-Abhängigkeiten (auch in Client-Komponenten nutzbar).
 *
 * Der Admin vergibt pro Mitarbeiter, welche Apps freigeschaltet sind
 * (employees.app_access). CEO und Admin haben immer Zugriff auf alle Apps.
 *
 * enforcement:
 *  - "intern": Seiten der Schlutte, serverseitig per requireAppAccess() geschützt.
 *  - "datenbank": eigenständige App am selben Supabase-Projekt (Login + Daten);
 *              Zugriff per Row Level Security, public.has_app_access() — Gerda.
 */

import type { BadgeKey } from "@/lib/inbox/counts";
import { REGIE_AKTIV } from "./abnahme/regie-aktiv.ts";

export type AppKey =
  | "gerda"
  | "werkstatt"
  | "personal"
  | "warenbestand"
  | "bestellliste"
  | "urlaub"
  | "pandacad"
  | "auslagen"
  | "abnahme"
  | "visitenkarten"
  | "wochenplanung";

export type AppGroup = "werkstatt-lager" | "buero-personal" | "planung-tools";

export const APP_GROUPS: readonly { key: AppGroup; title: string }[] = [
  { key: "werkstatt-lager", title: "Werkstatt und Lager" },
  { key: "buero-personal", title: "Büro und Personal" },
  { key: "planung-tools", title: "Planung und Tools" },
];

/** Icon-Namen der App-Kacheln und des App-Wechslers (gerendert in components/ui/AppIcon.tsx). */
export type AppIconName =
  | "workshop" | "staff" | "order" | "vacation" | "inventory" | "report" | "receipt" | "cad" | "abnahme" | "visitenkarte" | "week";

/** Eintrag der Unternavigation (Zeile 2 der Shell, mobil Tab-Leiste unten). */
export type AppNavItem = {
  label: string;
  href: string;
  /** Zusätzliche Pfad-Präfixe, für die der Tab aktiv ist. */
  match?: string[];
  /** Query-Wert (z. B. "neu=regie"), bei dem dieser Tab NICHT aktiv ist, obwohl der Pfad passt (Schwester-Tab mit Query). */
  nichtBei?: string;
  /** Nur für CEO/Admin sichtbar. */
  finance?: boolean;
  /** Icon der mobilen Tab-Leiste (components/ui/Icon.tsx). */
  icon?: "receipt" | "doc-stripe" | "user" | "card" | "settings" | "home" | "list" | "archive" | "box" | "mail";
  /** Nur bei exakt gleichem Pfad aktiv (z. B. Übersicht-Tab). */
  exact?: boolean;
  /** Roter Punkt mit offenen Eingängen (nur CEO/Admin, Zähler aus lib/inbox/counts.ts). */
  badge?: BadgeKey;
};

export type AppDefinition = {
  key: AppKey;
  title: string;
  enforcement: "intern" | "datenbank";
  live: boolean;
  href: string;
  group: AppGroup;
  icon: AppIconName;
  /** Kurzbeschreibung für die Startseite. */
  hint: string;
  nav: readonly AppNavItem[];
  /** Unternavigation als Seitenleiste in der App selbst (statt Tabs in Zeile 2 ab 768 px). */
  sideNav?: boolean;
  /** Nur CEO/Admin: nicht freischaltbar (fehlt in „Zugänge“ und im Mitarbeiter-Formular). */
  adminOnly?: boolean;
  /** Solange `live: false`: CEO/Admin können die Kachel schon öffnen, alle anderen sehen „bald“. */
  adminVorab?: boolean;
};

export const APPS: readonly AppDefinition[] = [
  {
    key: "werkstatt", title: "Werkstatt", enforcement: "intern", live: true,
    href: "/werkstatt", group: "werkstatt-lager", icon: "workshop",
    hint: "Kommissionen verwalten, Palettenlabel und Laufzettel erstellen, drucken und archivieren.",
    nav: [
      { label: "Übersicht", href: "/werkstatt", exact: true, icon: "home" },
      { label: "Kommissionen", href: "/werkstatt/kommissionen", match: ["/werkstatt/dokument-erstellen"], icon: "list" },
      { label: "Archiv", href: "/werkstatt/archiv", icon: "archive" },
    ],
  },
  {
    key: "abnahme", title: "Abnahme", enforcement: "intern", live: true, sideNav: true,
    href: "/abnahme", group: "werkstatt-lager", icon: "abnahme",
    hint: "Abnahmeprotokolle und Regieberichte: Begehung auf dem Tablet, auch ohne Internet, mit Unterschrift und PDF.",
    nav: [
      { label: "Ablage", href: "/abnahme", exact: true, icon: "archive", match: ["/abnahme/protokoll", "/abnahme/regie/ansicht"] },
      { label: "Neues Protokoll", href: "/abnahme/neu", icon: "doc-stripe", match: ["/abnahme/import"] },
      { label: "Begehung", href: "/abnahme/begehung", icon: "list", nichtBei: "neu=regie" },
      // Regiebericht ausgeblendet, solange REGIE_AKTIV = false (lib/abnahme/regie-aktiv.ts).
      ...(REGIE_AKTIV ? [{ label: "Regiebericht", href: "/abnahme/begehung?neu=regie", icon: "receipt", match: ["/abnahme/regie"] } satisfies AppNavItem] : []),
    ],
  },
  {
    key: "warenbestand", title: "Warenbestand", enforcement: "intern", live: true,
    href: "/warenbestand", group: "werkstatt-lager", icon: "inventory",
    hint: "Mobiles Kommissionslager. Wird in die Schlutte übernommen.",
    nav: [],
  },
  {
    key: "bestellliste", title: "Bestellliste", enforcement: "intern", live: true,
    href: "/bestellliste", group: "werkstatt-lager", icon: "order",
    hint: "Material, Beschläge und Verbrauch erfassen, Sammelbestellung vorbereiten.",
    nav: [],
  },
  {
    key: "personal", title: "Vorlagen", enforcement: "intern", live: true,
    href: "/personal", group: "buero-personal", icon: "staff",
    hint: "Vorlagen für Büro und Verwaltung, z. B. Auftragsoberfläche (Muster).",
    nav: [],
  },
  {
    key: "auslagen", title: "Auslagen", enforcement: "intern", live: true,
    href: "/auslagen", group: "buero-personal", icon: "receipt",
    hint: "Belege fotografieren, Auslagenanträge stellen, Kreditkarten abgleichen.",
    nav: [
      { label: "Belege", href: "/auslagen", match: ["/auslagen/erfassen", "/auslagen/belege"], icon: "receipt" },
      { label: "Anträge", href: "/auslagen/antraege", match: ["/auslagen/antrag"], icon: "doc-stripe" },
      { label: "Eingang", href: "/auslagen/eingang", finance: true, icon: "doc-stripe", badge: "auslagen" },
      { label: "Profil", href: "/auslagen/profil", icon: "user" },
      { label: "Abgleich", href: "/auslagen/abgleich", finance: true, icon: "card" },
      { label: "Einstellungen", href: "/auslagen/einstellungen", finance: true, icon: "settings" },
    ],
  },
  {
    key: "urlaub", title: "Urlaub", enforcement: "intern", live: true,
    href: "/urlaub", group: "buero-personal", icon: "vacation",
    hint: "Urlaub und Abwesenheit beantragen.",
    nav: [
      { label: "Übersicht", href: "/urlaub", exact: true, icon: "home" },
      { label: "Eingang", href: "/urlaub/verwaltung", exact: true, finance: true, icon: "mail", match: ["/urlaub/verwaltung/antrag"], badge: "urlaub" },
      { label: "Team", href: "/urlaub/verwaltung/team", finance: true, icon: "list" },
      { label: "Konten", href: "/urlaub/verwaltung/konten", finance: true, icon: "user" },
      { label: "Einstellungen", href: "/urlaub/verwaltung/einstellungen", finance: true, icon: "settings" },
    ],
  },
  {
    key: "visitenkarten", title: "Visitenkarten", enforcement: "intern", live: true, adminOnly: true,
    href: "/visitenkarten", group: "buero-personal", icon: "visitenkarte",
    hint: "Digitale Visitenkarten je Brand: Kontaktseite, vCard, QR-Code und Statistik.",
    nav: [
      { label: "Übersicht", href: "/visitenkarten", exact: true, icon: "home", match: ["/visitenkarten/karte"] },
      { label: "Neue Karte", href: "/visitenkarten/neu", icon: "doc-stripe" },
      { label: "Statistik", href: "/visitenkarten/statistik", icon: "list" },
    ],
  },
  {
    key: "gerda", title: "Gerda", enforcement: "datenbank", live: true,
    href: "/gerda", group: "planung-tools", icon: "report",
    hint: "Aufgaben und Auswertungen, Kennzahlen erfassen und exportieren.",
    nav: [],
  },
  {
    // live: false bis zur Abnahme von Schritt 4. Die Adresse funktioniert für Freigeschaltete schon.
    key: "wochenplanung", title: "Wochenplanung", enforcement: "datenbank", live: false, adminVorab: true,
    href: "/wochenplanung", group: "planung-tools", icon: "week",
    hint: "Personen, Maschinen und beide Werke planen, von der Arbeitsvorbereitung bis versandfertig.",
    nav: [],
  },
  {
    key: "pandacad", title: "PandaCAD", enforcement: "intern", live: true,
    href: "/pandacad", group: "planung-tools", icon: "cad",
    hint: "Palette CAD installieren und einrichten.",
    nav: [],
  },
];

/** Unternavigation des Admin-Bereichs (nur CEO/Admin). */
export const ADMIN_NAV: readonly AppNavItem[] = [
  { label: "Mitarbeiter", href: "/admin/mitarbeiter", icon: "user", badge: "registrierungen" },
  { label: "Zugänge", href: "/admin/zugaenge", icon: "settings" },
  { label: "Feedback", href: "/admin/feedback", icon: "mail", badge: "feedback" },
  { label: "Update-Mails", href: "/admin/updates", icon: "doc-stripe" },
  { label: "Gerda-Mails", href: "/admin/gerda-mails", icon: "mail" },
];

export const ALL_APP_KEYS: readonly AppKey[] = APPS.map((app) => app.key);

/** Apps, die der Admin einzelnen Mitarbeitern freischalten kann (ohne adminOnly). */
export const GRANTABLE_APPS: readonly AppDefinition[] = APPS.filter((app) => !app.adminOnly);
export const GRANTABLE_APP_KEYS: readonly AppKey[] = GRANTABLE_APPS.map((app) => app.key);

export function isAppKey(value: unknown): value is AppKey {
  return typeof value === "string" && (ALL_APP_KEYS as readonly string[]).includes(value);
}

export function appTitle(key: AppKey): string {
  return APPS.find((app) => app.key === key)?.title ?? key;
}

/** Beliebige Eingabe (DB-Array, FormData-Werte) → gültige, eindeutige, freischaltbare App-Keys (ohne adminOnly). */
export function parseAppKeys(values: unknown): AppKey[] {
  if (!Array.isArray(values)) return [];
  return GRANTABLE_APP_KEYS.filter((key) => values.includes(key));
}

/**
 * Effektive Freischaltungen eines Mitarbeiters.
 *  - CEO/Admin: immer alle Apps (kann sich nicht selbst aussperren).
 *  - appAccess undefined/null: Spalte fehlt noch (Migration nicht gelaufen)
 *    → alle freischaltbaren Apps, damit bis dahin niemand ausgesperrt wird.
 *  - adminOnly-Apps (z. B. Visitenkarten) nur für CEO/Admin.
 *  - sonst: genau die vergebenen Apps.
 */
export function resolveAppAccess(
  appAccess: readonly string[] | null | undefined,
  hasAdminRights: boolean
): AppKey[] {
  if (hasAdminRights) return [...ALL_APP_KEYS];
  if (appAccess == null) return [...GRANTABLE_APP_KEYS];
  return parseAppKeys(appAccess);
}

export function getApp(key: AppKey): AppDefinition {
  return APPS.find((app) => app.key === key)!;
}

/** Zu einem Pfad gehörende App (längster passender href-Präfix), sonst undefined. */
export function appForPath(pathname: string): AppDefinition | undefined {
  return APPS.filter((app) => pathname === app.href || pathname.startsWith(`${app.href}/`)).sort(
    (a, b) => b.href.length - a.href.length
  )[0];
}

/** Ist ein Nav-Eintrag für den Pfad aktiv? (Tabs der Shell, Admin-Tabs) */
export function isNavItemActive(item: AppNavItem, pathname: string, search = ""): boolean {
  const [basis, query] = item.href.split("?");
  const params = new URLSearchParams(search);
  if (query) {
    // Tab mit Query: nur aktiv, wenn Pfad und alle Query-Paare passen (oder über `match`).
    const soll = new URLSearchParams(query);
    if (pathname === basis && Array.from(soll).every(([k, v]) => params.get(k) === v)) return true;
  } else {
    if (item.nichtBei) {
      const [k, v] = item.nichtBei.split("=");
      if (pathname === basis && params.get(k) === v) return false;
    }
    if (pathname === basis) return true;
    if (!item.exact && pathname.startsWith(`${basis}/`)) return true;
  }
  return (item.match ?? []).some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Freigeschaltete Apps, gruppiert für Startseite und App-Wechsler. `live` = für diesen Nutzer anklickbar. */
export function appsByGroup(allowed: readonly AppKey[], hasAdminRights: boolean) {
  return APP_GROUPS.map((group) => ({
    ...group,
    apps: APPS.filter((app) => app.group === group.key && allowed.includes(app.key)).map((app) => ({
      ...app,
      live: app.live || (hasAdminRights && app.adminVorab === true),
    })),
  })).filter((group) => group.apps.length > 0);
}
