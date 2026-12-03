<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

<!-- Schlutte-Regeln -->
# Changelog und Update-Mails

Jeder neue Eintrag in `lib/changelog.ts` mit Wirkung für Mitarbeiter bekommt `mail`-Punkte: je Punkt ein Satz, was neu ist, plus warum (Nutzen für die Arbeit), max. 3–5 Punkte, Wichtiges zuerst, je Punkt mit Bereich (`{ bereich: "Abnahme", text: "…" }`, ohne „Abnahme:“ im Text; ohne Bereich = „Allgemein“), ohne Technikbegriffe (Sync, Migration, RLS, Popup, Server, Cache, Version, Bug-IDs). Reine Admin- oder Technik-Änderungen: `mail: []`. Diese Punkte verschickt CEO/Admin unter `/admin/updates` (Details: DECISIONS.md, „Update-Mails“).

# Abschlussbericht

Jeder Abschlussbericht nennt ausdrücklich den Merge- und Deploy-Status: Zweig, PR-Nummer, gemergt ja/nein, Vercel-Produktions-Deploy grün ja/nein. Ohne Merge heißt es im Bericht „nicht live“ (Lesson in DECISIONS.md, 1.14.1).
