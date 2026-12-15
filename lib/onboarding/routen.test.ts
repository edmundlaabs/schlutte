import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const app = (...teile: string[]) => join(process.cwd(), "app", ...teile);

test("Sperre: /willkommen liegt außerhalb von (app) (keine Redirect-Schleife)", () => {
  assert.ok(existsSync(app("(onboarding)", "willkommen", "page.tsx")));
  assert.ok(!existsSync(app("(app)", "willkommen")));
});

test("Sperre: das (app)-Layout leitet über mussZumOnboarding auf /willkommen um", () => {
  const layout = readFileSync(app("(app)", "layout.tsx"), "utf8");
  assert.match(layout, /mussZumOnboarding\(/);
  assert.match(layout, /redirect\("\/willkommen"\)/);
  // Die Sperre steht vor dem Laden der Shell-Daten
  assert.ok(layout.indexOf('redirect("/willkommen")') < layout.indexOf("getReleasePopup(ctx.userId)"));
});

test("Ausgenommene Routen liegen nicht unter (app) und sind damit nicht gesperrt", () => {
  for (const ordner of ["api", "print", "print-personal", "p", "k", "app", "login", "passwort-neu", "passwort-vergessen", "registrieren"]) {
    assert.ok(existsSync(app(ordner)), `app/${ordner} fehlt`);
    assert.ok(!existsSync(app("(app)", ordner)), `app/(app)/${ordner} würde gesperrt`);
  }
});

test("Geschützte Routen liegen unter (app)", () => {
  for (const ordner of ["konto", "abnahme", "urlaub", "auslagen", "werkstatt", "admin"]) {
    assert.ok(existsSync(app("(app)", ordner)), `app/(app)/${ordner} fehlt`);
  }
  assert.ok(existsSync(app("(app)", "page.tsx")), "Startseite / liegt unter (app)");
});

test("Proxy: /willkommen ist nicht öffentlich (Login erforderlich)", () => {
  const proxy = readFileSync(join(process.cwd(), "proxy.ts"), "utf8");
  assert.ok(!proxy.includes("willkommen"));
});
