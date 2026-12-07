import test from "node:test";
import assert from "node:assert/strict";
import { loginRedirectTarget, safeNextPath } from "./next-path.ts";
import { appBasisUrl, protokollLink } from "../app-url.ts";

// 1.17.0: Der Link aus der Zuweisungs-Mail führt nach dem Login wieder auf das Protokoll (proxy.ts setzt ?next=).

test("Rücksprung auf /abnahme/protokoll/{id} nach dem Login", () => {
  const ziel = "/abnahme/protokoll/0b9c7a2e-1111-4c3b-9a55-2f1d3e4c5b6a";
  assert.equal(safeNextPath(ziel), ziel);
  assert.equal(loginRedirectTarget(ziel), ziel);
  // So baut proxy.ts die Login-Adresse; die Login-Seite liest next wieder aus.
  const login = new URL("https://intern.grabner.design/login");
  login.searchParams.set("next", safeNextPath(ziel)!);
  assert.equal(loginRedirectTarget(login.searchParams.get("next")), ziel);
});

test("Kein Open Redirect: nur relative Ziele derselben Origin", () => {
  for (const boese of ["https://evil.example/abnahme", "//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)", "abnahme/protokoll/x", "/login?next=/x"]) {
    assert.equal(loginRedirectTarget(boese), "/", boese);
  }
});

test("Link in der Mail: Basis aus NEXT_PUBLIC_APP_URL, sonst NEXT_PUBLIC_PUBLIC_BASE_URL, sonst Standard; nie leer", () => {
  assert.equal(appBasisUrl({ app: "https://intern.grabner.design/", publicBase: "https://alt.example" }), "https://intern.grabner.design");
  assert.equal(appBasisUrl({ app: " ", publicBase: "https://schlutte.vercel.app" }), "https://schlutte.vercel.app");
  assert.equal(appBasisUrl({}), "https://intern.grabner.design");
  assert.equal(protokollLink("abc", "https://intern.grabner.design/"), "https://intern.grabner.design/abnahme/protokoll/abc");
  const pfad = new URL(protokollLink("abc", "https://intern.grabner.design")).pathname;
  assert.equal(safeNextPath(pfad), "/abnahme/protokoll/abc");
});
