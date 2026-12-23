import Link from "next/link";

export default function KeinLabel() {
  return (
    <div style={{ padding: "40px 24px", maxWidth: 640, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
      <h1 className="grb-h-h1">Kein gespeichertes Label</h1>
      <p style={{ fontFamily: "var(--font-sans)", fontSize: 15, lineHeight: 1.5, margin: 0 }}>Für diese Kommission gibt es nichts zu drucken. Bitte zuerst das Label anlegen und speichern.</p>
      <Link href="/werkstatt/kommissionen" className="grb-btn grb-btn-primary">Zu den Kommissionen</Link>
    </div>
  );
}
