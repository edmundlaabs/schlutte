"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Eigene Kameraansicht mit „Abbrechen“ während der Aufnahme. Mehrere Fotos nacheinander möglich;
 * „Fertig“ übergibt alle, „Abbrechen“ verwirft sie. Ohne Kamerazugriff (oder Browser ohne getUserMedia)
 * wird stattdessen `onFallback` aufgerufen (System-Kamera über das Dateifeld).
 */
export function KameraOverlay({ onFertig, onAbbrechen, onFallback }: {
  onFertig: (dateien: File[]) => void;
  onAbbrechen: () => void;
  onFallback: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fallback = useRef(onFallback);
  useEffect(() => {
    fallback.current = onFallback;
  }, [onFallback]);
  const [bereit, setBereit] = useState(false);
  const [dateien, setDateien] = useState<File[]>([]);
  const [blitz, setBlitz] = useState(false);

  useEffect(() => {
    let aktiv = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      fallback.current();
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 4032 }, height: { ideal: 3024 } }, audio: false })
      .then((s) => {
        if (!aktiv) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().then(() => setBereit(true)).catch(() => setBereit(true));
        }
      })
      .catch(() => {
        if (aktiv) fallback.current();
      });
    return () => {
      aktiv = false;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, []);

  function ausloesen() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")?.drawImage(v, 0, 0);
    c.toBlob(
      (b) => {
        if (!b) return;
        setDateien((d) => [...d, new File([b], `foto-${Date.now()}.jpg`, { type: "image/jpeg" })]);
        setBlitz(true);
        window.setTimeout(() => setBlitz(false), 120);
      },
      "image/jpeg",
      0.92
    );
  }

  return (
    <div className="abn-kamera" role="dialog" aria-modal="true" aria-label="Foto aufnehmen">
      <video ref={video} className="abn-kamera-video" playsInline muted autoPlay />
      {blitz && <div className="abn-kamera-blitz" aria-hidden />}
      <div className="abn-kamera-leiste">
        <button type="button" className="abn-kamera-btn" onClick={onAbbrechen}>Abbrechen</button>
        <button type="button" className="abn-kamera-ausloeser" aria-label="Foto aufnehmen" disabled={!bereit} onClick={ausloesen}>
          {dateien.length > 0 && <span className="abn-kamera-zahl">{dateien.length}</span>}
        </button>
        <button type="button" className="abn-kamera-btn" disabled={dateien.length === 0} onClick={() => onFertig(dateien)}>
          Fertig{dateien.length > 0 ? ` (${dateien.length})` : ""}
        </button>
      </div>
    </div>
  );
}
