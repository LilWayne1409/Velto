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
const js = ts.transpileModule(
  readFileSync(join(process.cwd(), "src", "components", "layout", "app-shell.tsx"), "utf8"),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
).outputText;
const exports: { AppShell?: React.ComponentType<{
  children?: React.ReactNode; organizationId: string; organizationName: string;
  organizations: Array<{ id: string; name: string }>; role: string;
}> } = {};
function mockedRequire(name: string) {
  if (name === "next/link") return { default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement("a", { href }, children) };
  if (name === "@/components/layout/notification-counts") return { NotificationBadge: ({ kind }: { kind: string }) => React.createElement("span", { "data-kind": kind }) };
  if (name === "@/components/layout/mobile-navigation-menu") return { MobileNavigationMenu: ({ children }: { children: React.ReactNode }) => React.createElement("details", null, children) };
  if (name === "@/components/pwa/network-status") return { NetworkStatus: () => null };
  if (name === "@/components/theme/theme-toggle") return { ThemeToggle: () => null };
  if (name === "@/app/(dashboard)/actions") return { switchOrganization() {} };
  return require(name);
}
runInNewContext(js, { exports, require: mockedRequire, console });

test("desktop and mobile navigation show search before dashboard and badges for orders, inbox and reports", () => {
  assert.ok(exports.AppShell);
  const html = renderToStaticMarkup(React.createElement(exports.AppShell, {
    organizationId: "org", organizationName: "Test", organizations: [{ id: "org", name: "Test" }],
    role: "owner",
  }, null));
  for (const navigation of html.matchAll(/<nav\b[^>]*>([\s\S]*?)<\/nav>/g)) {
    const contents = navigation[1];
    assert.ok(contents.indexOf("Globale Suche") < contents.indexOf("Dashboard"));
    assert.doesNotMatch(contents, /dashboard#notifications/);
    assert.match(contents, /Aufträge<span data-kind="order"/);
    assert.match(contents, /E-Mail-Eingang<span data-kind="email"/);
    assert.match(contents, /Arbeitsberichte<span data-kind="workReport"/);
  }
  assert.equal([...html.matchAll(/<nav\b/g)].length, 2);
});

test("a single new email and order produce a visible one, while zero is hidden", () => {
  const badgeJs = ts.transpileModule(
    readFileSync(join(process.cwd(), "src", "components", "layout", "notification-counts.tsx"), "utf8"),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
  ).outputText;
  const badgeExports: { NotificationBadge?: React.ComponentType<{ kind: "email" | "order" | "workReport" }> } = {};
  function badgeRequire(name: string) {
    if (name === "react") return { ...require("react"), useContext: () => ({ counts: { all: 0, email: 1, order: 1, workReport: 0 }, error: false }) };
    if (name === "next/navigation") return {};
    return require(name);
  }
  runInNewContext(badgeJs, { exports: badgeExports, require: badgeRequire, console });
  assert.ok(badgeExports.NotificationBadge);
  for (const kind of ["email", "order"] as const) {
    const html = renderToStaticMarkup(React.createElement(badgeExports.NotificationBadge, { kind }));
    assert.match(html, /aria-hidden="true">1</);
    assert.match(html, /1 (neue oder zu prüfende E-Mails|neue Aufträge)/);
  }
  assert.equal(renderToStaticMarkup(React.createElement(badgeExports.NotificationBadge, { kind: "workReport" })), "");
});
