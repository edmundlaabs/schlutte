"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { APPS, isNavItemActive } from "@/lib/apps";
import { useSuchString } from "@/components/shell/useSuchString";

/**
 * Seitenleiste der App Visu – gleiche Gestaltung wie die Abnahme (Klassen `abn-side*` aus styles/abnahme.css).
 * Ab 768 px sichtbar, mobil bleibt die Tab-Leiste der Shell unten. Ein-/ausblendbar, Wahl je Gerät.
 */
export function VisuSideNav({ finance }: { finance: boolean }) {
  const pathname = usePathname() ?? "/visu";
  const suche = useSuchString();
  const app = APPS.find((a) => a.key === "visu");
  const items = (app?.nav ?? []).filter((i) => !i.finance || finance);
  const [aus, setAus] = useState(false);
  useEffect(() => {
    queueMicrotask(() => {
      try {
        setAus(window.localStorage.getItem("visu-nav-aus") === "1");
      } catch {
        /* nicht verfügbar */
      }
    });
  }, []);
  function umschalten(neu: boolean) {
    setAus(neu);
    try {
      window.localStorage.setItem("visu-nav-aus", neu ? "1" : "0");
    } catch {
      /* nicht verfügbar */
    }
  }

  return (
    <>
      {aus && (
        <button type="button" className="abn-side-toggle is-offen" onClick={() => umschalten(false)} aria-label="Navigation einblenden" aria-expanded={false} title="Navigation einblenden">
          <span aria-hidden>☰</span>
        </button>
      )}
      <aside className={`abn-side${aus ? " is-aus" : ""}`} aria-label="Visu">
        <button type="button" className="abn-side-toggle" onClick={() => umschalten(true)} aria-label="Navigation ausblenden" aria-expanded title="Navigation ausblenden">
          <span aria-hidden>‹</span>
        </button>
        <Link href="/visu" className="abn-side-brand" aria-label="Visu – Übersicht">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/grabner-g.svg" alt="" width={40} height={40} className="abn-side-g" />
          <span className="abn-side-title">
            <span className="abn-side-kicker">Schlutte</span>
            <span>Visu</span>
          </span>
        </Link>
        <nav className="abn-side-nav">
          {items.map((item, i) => {
            const active = isNavItemActive(item, pathname, suche);
            return (
              <Link key={item.href} href={item.href} className={active ? "is-active" : undefined} aria-current={active ? "page" : undefined} title={item.label}>
                <span className="abn-side-nr">{String(i + 1).padStart(2, "0")}</span>
                <span className="abn-side-label">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
