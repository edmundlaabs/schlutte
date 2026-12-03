"use client";

import { useEffect, useRef, type ReactNode } from "react";
import "photoswipe/dist/photoswipe.css";

/**
 * Lightbox der Mängelliste (PhotoSwipe 5, wie auf /p/): Jeder Container `.abn-beh-gal` ist eine eigene Galerie
 * (Vorher bzw. Nachher einer Zeile), Kinder sind `<a href=Original data-pswp-width/-height data-caption>`.
 */
export function BehebungGalerie({ children }: { children: ReactNode }) {
  const wurzel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let weg: (() => void) | undefined;
    let abgebrochen = false;
    (async () => {
      const { default: PhotoSwipeLightbox } = await import("photoswipe/lightbox");
      if (abgebrochen || !wurzel.current) return;
      const lb = new PhotoSwipeLightbox({
        gallery: ".abn-beh-gal",
        children: "a[data-pswp-width]",
        pswpModule: () => import("photoswipe"),
        closeTitle: "Schließen",
        arrowPrevTitle: "Zurück",
        arrowNextTitle: "Weiter",
        zoomTitle: "Zoom",
        bgOpacity: 0.96,
        wheelToZoom: true,
        imageClickAction: "zoom",
        tapAction: "toggle-controls",
        doubleTapAction: "zoom",
        maxZoomLevel: 4,
      });
      lb.on("loadComplete", ({ content, slide }) => {
        const img = content.element as HTMLImageElement | undefined;
        if (img && img.naturalWidth && (content.width !== img.naturalWidth || content.height !== img.naturalHeight)) {
          content.width = img.naturalWidth;
          content.height = img.naturalHeight;
          slide.width = img.naturalWidth;
          slide.height = img.naturalHeight;
          slide.updateContentSize(true);
        }
      });
      lb.on("uiRegister", () => {
        lb.pswp?.ui?.registerElement({
          name: "abn-caption", order: 9, isButton: false, appendTo: "root", html: "",
          onInit: (el, pswp) => {
            el.className = "abn-pswp-caption";
            pswp.on("change", () => {
              el.textContent = (pswp.currSlide?.data.element as HTMLElement | undefined)?.dataset.caption ?? "";
            });
          },
        });
      });
      lb.init();
      weg = () => lb.destroy();
    })();
    return () => {
      abgebrochen = true;
      weg?.();
    };
  }, []);
  return <div ref={wurzel}>{children}</div>;
}
