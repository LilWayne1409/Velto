import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import ts from "typescript";

const require = createRequire(import.meta.url);
function loadComponent(path: string, mocks: Record<string, object> = {}) {
  const js = ts.transpileModule(
    readFileSync(join(process.cwd(), path), "utf8"),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
  ).outputText;
  const exports: Record<string, React.ComponentType<{ status?: string; priority?: string; showPrefix?: boolean }>> = {};
  runInNewContext(js, {
    exports,
    require: (name: string) => mocks[name] ?? require(name),
  });
  return exports;
}

const orders = loadComponent("src\\components\\orders\\order-badges.tsx");
const badges = loadComponent("src\\components\\email\\email-badges.tsx", { "@/components/orders/order-badges": orders });

test("email statuses have distinct meaningful colors and preserve their labels", () => {
  for (const [status, label, tone] of [
    ["received", "Eingegangen", "bg-blue-50"],
    ["needs_review", "Prüfung erforderlich", "bg-amber-50"],
    ["processed", "Verarbeitet", "bg-emerald-50"],
    ["failed", "Fehler", "bg-red-50"],
    ["ignored", "Ignoriert", "bg-slate-100"],
  ]) {
    const html = renderToStaticMarkup(React.createElement(badges.EmailStatusBadge, { status }));
    assert.ok(html.includes(label));
    assert.ok(html.includes(tone));
    assert.match(html, /dark:bg-/);
  }
});

test("email priority reuses order colors without changing email wording", () => {
  const html = renderToStaticMarkup(React.createElement(badges.EmailPriorityBadge, { priority: "urgent" }));
  assert.match(html, /bg-red-50/);
  assert.match(html, /Priorität: Kritisch/);
  const detail = renderToStaticMarkup(React.createElement(badges.EmailPriorityBadge, { priority: "high", showPrefix: false }));
  assert.match(detail, /bg-amber-50/);
  assert.match(detail, />Hoch</);
  assert.doesNotMatch(detail, /Priorität:/);
});

test("unknown status and priority remain visible with a neutral color", () => {
  const status = renderToStaticMarkup(React.createElement(badges.EmailStatusBadge, { status: "unbekannt" }));
  const priority = renderToStaticMarkup(React.createElement(badges.EmailPriorityBadge, { priority: "unbekannt" }));
  for (const html of [status, priority]) {
    assert.match(html, /unbekannt/);
    assert.match(html, /bg-slate-100/);
  }
});
