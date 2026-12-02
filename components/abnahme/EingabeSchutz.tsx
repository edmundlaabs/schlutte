"use client";

import { useEffect } from "react";
import { attributeFuerFeld } from "@/lib/abnahme/eingabe";

/**
 * Einmal im Abnahme-Layout: setzt auf allen Freitextfeldern der Abnahme (auch später entstehende, z. B. in Dialogen)
 * Autokorrektur aus, Rechtschreibprüfung aus, Autovervollständigung aus, Satzanfang groß.
 * Außerdem hält sie die sichtbare Höhe (`--abn-vvh`, `--abn-vvt`) aktuell: Auf dem iPad schrumpft beim Öffnen der Tastatur
 * nur der sichtbare Bereich (visualViewport), nicht der Layout-Viewport – Dialoge richten sich danach, damit die Tastatur
 * das Feld nicht verdeckt.
 */
export function EingabeSchutz() {
  useEffect(() => {
    const wende = (el: Element) => {
      const a = attributeFuerFeld(el.tagName, el.getAttribute("type"));
      if (!a) return;
      for (const [k, v] of Object.entries(a)) if (el.getAttribute(k) !== v) el.setAttribute(k, v);
    };
    const alle = (root: ParentNode) => root.querySelectorAll("input, textarea").forEach(wende);
    alle(document);
    const obs = new MutationObserver((liste) => {
      for (const m of liste) {
        m.addedNodes.forEach((n) => {
          if (n.nodeType !== 1) return;
          const el = n as Element;
          wende(el);
          alle(el);
        });
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });

    const vv = window.visualViewport;
    const setzeHoehe = () => {
      const root = document.documentElement;
      if (!vv) return;
      root.style.setProperty("--abn-vvh", `${Math.round(vv.height)}px`);
      root.style.setProperty("--abn-vvt", `${Math.round(vv.offsetTop)}px`);
    };
    setzeHoehe();
    vv?.addEventListener("resize", setzeHoehe);
    vv?.addEventListener("scroll", setzeHoehe);

    // Fokussiertes Feld in einem Dialog nach dem Öffnen der Tastatur in den sichtbaren Bereich holen.
    const onFokus = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el || !el.closest(".abn-modal") || !/^(INPUT|TEXTAREA)$/.test(el.tagName)) return;
      window.setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 320);
    };
    document.addEventListener("focusin", onFokus);

    return () => {
      obs.disconnect();
      vv?.removeEventListener("resize", setzeHoehe);
      vv?.removeEventListener("scroll", setzeHoehe);
      document.removeEventListener("focusin", onFokus);
      document.documentElement.style.removeProperty("--abn-vvh");
      document.documentElement.style.removeProperty("--abn-vvt");
    };
  }, []);
  return null;
}
