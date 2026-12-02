"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { useShell } from "@/components/shell/ShellProvider";
import { Icon } from "@/components/ui/Icon";
import { useSuchString } from "./useSuchString";
import { ADMIN_NAV, appForPath, isNavItemActive, type AppNavItem } from "@/lib/apps";

/** Unternavigation des aktuellen Bereichs: Tabs oben (ab 768 px) bzw. Tab-Leiste unten (mobil). */
export function SubNav({
  variant,
  finance,
  isAdmin,
}: {
  variant: "top" | "tabs";
  finance: boolean;
  isAdmin: boolean;
}) {
  const pathname = usePathname() ?? "/";
  const suche = useSuchString();
  const { counts } = useShell();
  let items: readonly AppNavItem[] = [];
  let label = "Bereich";
  let side = false;
  if (pathname.startsWith("/admin")) {
    if (isAdmin) {
      items = ADMIN_NAV;
      label = "Admin";
    }
  } else {
    const app = appForPath(pathname);
    if (app) {
      items = app.nav;
      label = app.title;
      side = Boolean(app.sideNav);
    }
  }
  const visible = items.filter((item) => !item.finance || finance);
  if (visible.length === 0) return null;

  if (variant === "top") {
    // Apps mit eigener Seitenleiste (z. B. Abnahme) zeigen ab 768 px keine Tab-Zeile.
    if (side) return null;
    return (
      <nav className="shell-sub" aria-label={label}>
        {visible.map((item) => {
          const active = isNavItemActive(item, pathname, suche);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={active ? "is-active" : undefined}
              aria-current={active ? "page" : undefined}
            >
              {item.label}
              {item.badge && <Badge count={counts[item.badge]} kind={item.badge} />}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="shell-tabbar" aria-label={label}>
      {visible.map((item) => {
        const active = isNavItemActive(item, pathname, suche);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={active ? "shell-tab is-active" : "shell-tab"}
            aria-current={active ? "page" : undefined}
          >
            <Icon name={item.icon ?? "list"} size={22} stroke={1.5} />
            <span className="shell-tab-label">{item.label}</span>
            {item.badge && <Badge count={counts[item.badge]} kind={item.badge} />}
          </Link>
        );
      })}
    </nav>
  );
}
