"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BrandMark } from "@/components/ui/BrandMark";
import { AppIcon } from "@/components/ui/AppIcon";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { useShell } from "@/components/shell/ShellProvider";
import { APP_BADGE, sumCounts } from "@/lib/inbox/counts";
import { InstallAppButton } from "@/components/shell/InstallAppButton";
import { appForPath, type AppIconName } from "@/lib/apps";
import { createClient } from "@/lib/supabase/client";
import { NEWS_EINTRAEGE } from "@/lib/changelog";
import { InstallInfo } from "@/components/install/InstallInfo";
import { PraesentationViewer } from "@/components/news/PraesentationViewer";
import { KalenderPanel } from "@/components/shell/KalenderPanel";
import { VisitenkartePanel } from "@/components/shell/VisitenkartePanel";
import type { EigeneKarte } from "@/lib/data/visitenkarten-eigene";
import { findePraesentation, type Praesentation } from "@/lib/news/praesentationen";
import "@/styles/install-info.css";

const NEWS_SEEN_KEY = "schlutte-news-seen";
// Nur Versionen mit Mitarbeiter-News zählen: reine Technik-/Admin-Updates setzen keinen roten Punkt.
const NEWS_LATEST = NEWS_EINTRAEGE[0]?.version ?? "";

export type ShellApp = { key: string; title: string; href: string; live: boolean; icon: AppIconName };
export type ShellAppGroup = { key: string; title: string; apps: ShellApp[] };
/** onboarding: Link „Onboarding & Regeln“ zeigen (CEO/Admin immer, Mitarbeiter nur freigeschaltet). */
export type ShellUser = { name: string; initials: string; roleLabel: string; isAdmin: boolean; onboarding?: boolean };

/** Name des aktuellen Bereichs für den Breadcrumb (null = Startseite). */
function sectionName(pathname: string): string | null {
  if (pathname === "/") return null;
  const app = appForPath(pathname);
  if (app) return app.title;
  if (pathname.startsWith("/admin")) return "Admin";
  if (pathname.startsWith("/feedback")) return "Feedback";
  if (pathname.startsWith("/konto")) return "Mein Konto";
  return null;
}

/** Dunkelmodus aktiv? Explizites Attribut gewinnt; ohne Attribut gilt System-Dunkel nur dort, wo das CSS es auswertet (.aus-Seiten). */
function istDunkelAktiv(): boolean {
  const el = document.documentElement;
  const t = el.getAttribute("data-theme");
  if (t === "dark") return true;
  if (t === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches && el.matches(":has(.aus)");
}

export function ShellHeader({
  user,
  groups,
  karten = [],
}: {
  user: ShellUser;
  groups: ShellAppGroup[];
  /** Eigene aktive Visitenkarten; leer = kein Button */
  karten?: EigeneKarte[];
}) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { counts } = useShell();
  const adminSum = sumCounts(counts, ["feedback", "registrierungen"]);
  const [open, setOpen] = useState<"apps" | "user" | "news" | null>(null);
  const [newsUnread, setNewsUnread] = useState(false);
  const [praes, setPraes] = useState<Praesentation | null>(null);
  const [dark, setDark] = useState(false);
  const [kalender, setKalender] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const schliesseKalender = useCallback(() => setKalender(false), []);
  const [visitenkarte, setVisitenkarte] = useState(false);
  const schliesseVisitenkarte = useCallback(() => setVisitenkarte(false), []);
  const section = sectionName(pathname);
  const current = appForPath(pathname);

  // Menüs bei Navigation, Klick außerhalb und Escape schließen.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setOpen(null));
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() =>
      setDark(istDunkelAktiv())
    );
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        setNewsUnread(window.localStorage.getItem(NEWS_SEEN_KEY) !== NEWS_LATEST);
      } catch {
        setNewsUnread(false);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const toggleNews = () => {
    const next = open === "news" ? null : "news";
    setOpen(next);
    if (next) {
      setNewsUnread(false);
      try {
        window.localStorage.setItem(NEWS_SEEN_KEY, NEWS_LATEST);
      } catch {
        /* Speicher nicht verfügbar – egal */
      }
    }
  };

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    // Immer explizit setzen: Ohne Attribut würde unter System-Dunkel der Dunkelmodus (prefers-color-scheme) wieder greifen
    // und der Licht-Schalter wirkungslos bleiben.
    document.documentElement.setAttribute("data-theme", next ? "dark" : "light");
  };

  const logout = async () => {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <header className="shell-top" ref={rootRef}>
      <Link href="/" className="shell-brand" aria-label="Zur Startseite">
        <BrandMark />
      </Link>

      <div className="shell-pop">
        <button
          type="button"
          className={`shell-switch${open === "apps" ? " is-open" : ""}`}
          aria-haspopup="menu"
          aria-expanded={open === "apps"}
          onClick={() => setOpen(open === "apps" ? null : "apps")}
        >
          <Icon name="grid" size={16} />
          <span className="shell-switch-label">Apps</span>
          <Icon name="chevron-down" size={14} />
        </button>
        {open === "apps" && (
          <div className="shell-menu shell-menu-apps" role="menu">
            <Link href="/" role="menuitem" className="shell-menu-item">
              <Icon name="home" size={18} />
              <span>Startseite</span>
            </Link>
            {groups.map((group) => (
              <div key={group.key} className="shell-menu-group">
                <span className="shell-menu-eyebrow">{group.title}</span>
                {group.apps.map((app) =>
                  app.live ? (
                    <Link
                      key={app.key}
                      href={app.href}
                      role="menuitem"
                      className={`shell-menu-item${current?.key === app.key ? " is-current" : ""}`}
                    >
                      <AppIcon name={app.icon} size={18} stroke={1.5} />
                      <span>{app.title}</span>
                      {APP_BADGE[app.key] && <Badge count={counts[APP_BADGE[app.key]!]} kind={APP_BADGE[app.key]} />}
                    </Link>
                  ) : (
                    <span key={app.key} className="shell-menu-item is-disabled" aria-disabled="true">
                      <AppIcon name={app.icon} size={18} stroke={1.5} />
                      <span>{app.title}</span>
                      <em>bald</em>
                    </span>
                  )
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <nav className="shell-crumb" aria-label="Breadcrumb">
        {section ? (
          <>
            <Link href="/">Start</Link>
            <span aria-hidden="true">/</span>
            <strong aria-current="page">{section}</strong>
          </>
        ) : (
          <strong aria-current="page">Start</strong>
        )}
      </nav>

      <div className="shell-right">
        {karten.length > 0 && (
          <button
            type="button"
            className="shell-newsbtn shell-vkbtn"
            aria-label="Visitenkarte"
            aria-haspopup="dialog"
            aria-expanded={visitenkarte}
            onClick={() => {
              setOpen(null);
              setVisitenkarte(true);
            }}
          >
            <span className="shell-vk-text">VISITENKARTE</span>
            <span className="shell-vk-icon" aria-hidden="true">
              <AppIcon name="visitenkarte" size={18} stroke={1.5} />
            </span>
          </button>
        )}
        <div className="shell-pop">
          <button
            type="button"
            className={`shell-newsbtn${open === "news" ? " is-open" : ""}`}
            aria-haspopup="dialog"
            aria-expanded={open === "news"}
            aria-label={newsUnread ? "News – neue Meldungen" : "News"}
            onClick={toggleNews}
          >
            NEWS
            {newsUnread && <span className="shell-newsdot" aria-hidden="true" />}
          </button>
          {open === "news" && (
            <div className="shell-menu shell-menu-news" role="dialog" aria-label="News und Neuigkeiten">
              <span className="shell-menu-eyebrow">Neuigkeiten</span>
              {NEWS_EINTRAEGE.slice(0, 4).map((entry) => (
                <article key={entry.version} className="shell-news-entry">
                  <header>
                    <strong>Version {entry.version}</strong>
                    <span>{entry.date}</span>
                  </header>
                  <ul>
                    {entry.news.map((line) => <li key={line}>{line}</li>)}
                  </ul>
                  {(() => {
                    const p = findePraesentation(entry.praesentation);
                    return p ? (
                      <button
                        type="button"
                        className="shell-news-praes"
                        onClick={() => {
                          setOpen(null);
                          setPraes(p);
                        }}
                      >
                        Präsentation ansehen · {p.folien.length} Folien →
                      </button>
                    ) : null;
                  })()}
                </article>
              ))}
              <InstallInfo />
              <Link href="/feedback" className="shell-menu-item shell-news-all">Alle Änderungen ansehen</Link>
            </div>
          )}
        </div>
        <button
          type="button"
          className="shell-iconbtn"
          aria-label="Kalender öffnen"
          title="Kalender mit Kalenderwochen und Feiertagen"
          aria-haspopup="dialog"
          aria-expanded={kalender}
          onClick={() => {
            setOpen(null);
            setKalender(true);
          }}
        >
          <Icon name="calendar" size={18} />
        </button>
        <Link href="/feedback" className="shell-iconbtn shell-feedback-top" aria-label="Feedback" title="Feedback an Eddy">
          <Icon name="mail" size={18} />
        </Link>
        <div className="shell-pop">
          <button
            type="button"
            className="shell-avatar"
            aria-haspopup="menu"
            aria-expanded={open === "user"}
            aria-label={`Konto von ${user.name}`}
            onClick={() => setOpen(open === "user" ? null : "user")}
          >
            {user.initials}
            {user.isAdmin && <Badge count={adminSum} label={`${adminSum} offene Vorgänge im Admin-Bereich`} className="shell-avatar-badge" />}
          </button>
          {open === "user" && (
            <div className="shell-menu shell-menu-user" role="menu">
              <div className="shell-menu-who">
                <strong>{user.name}</strong>
                <span>{user.roleLabel} · {user.initials}</span>
              </div>
              <Link href="/konto" role="menuitem" className="shell-menu-item">Mein Konto</Link>
              {user.onboarding && (
                <Link href="/konto/onboarding" role="menuitem" className="shell-menu-item">Onboarding &amp; Regeln</Link>
              )}
              <Link href="/feedback" role="menuitem" className="shell-menu-item shell-feedback-menu">Feedback</Link>
              <Link href="/passwort-neu" role="menuitem" className="shell-menu-item">Passwort ändern</Link>
              {user.isAdmin && (
                <>
                  <Link href="/admin/mitarbeiter" role="menuitem" className="shell-menu-item">
                    Mitarbeiterverwaltung
                    <Badge count={counts.registrierungen} kind="registrierungen" />
                  </Link>
                  <Link href="/admin/zugaenge" role="menuitem" className="shell-menu-item">Zugänge</Link>
                  <Link href="/admin/feedback" role="menuitem" className="shell-menu-item">
                    Feedback
                    <Badge count={counts.feedback} kind="feedback" />
                  </Link>
                  <Link href="/admin/updates" role="menuitem" className="shell-menu-item">Update-Mails</Link>
                  <Link href="/admin/gerda-mails" role="menuitem" className="shell-menu-item">Gerda-Mails</Link>
                </>
              )}
              <button type="button" role="menuitem" className="shell-menu-item" onClick={toggleTheme}>
                {dark ? "Helles Design" : "Dunkles Design"}
              </button>
              <InstallAppButton onOpen={() => setOpen(null)} />
              <button type="button" role="menuitem" className="shell-menu-item is-danger" onClick={logout}>
                Abmelden
              </button>
            </div>
          )}
        </div>
      </div>
      {kalender && <KalenderPanel onClose={schliesseKalender} />}
      {visitenkarte && karten.length > 0 && <VisitenkartePanel karten={karten} onClose={schliesseVisitenkarte} />}
      {praes && <PraesentationViewer praesentation={praes} onClose={() => setPraes(null)} />}
    </header>
  );
}
