import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

function pageWithReportError(error: { code: string; message: string } | null, searchParams: object = {}) {
  const supabase = {
    from(table: string) {
      return {
        select() { return this; },
        eq() { return this; },
        neq() { return this; },
        order() { return this; },
        async maybeSingle() { return { data: { external_work_report_ai_consent: false }, error: null }; },
        then(resolve: (result: { data: never[] | null; error: typeof error | null }) => void) {
          resolve(table === "work_reports" && error ? { data: null, error } : { data: [], error: null });
        },
      };
    },
  };
  const js = ts.transpileModule(
    readFileSync(join(process.cwd(), "src", "app", "(dashboard)", "work-reports", "page.tsx"), "utf8"),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
  ).outputText;
  const exports: { default?: (props: { searchParams: Promise<object> }) => Promise<React.ReactNode> } = {};
  function mockedRequire(name: string) {
    if (name === "next/cache") return { revalidatePath() {} };
    if (name === "next/link") return { default: () => null };
    if (name === "@/components/ui/button") return { Button: () => null };
    if (name === "@/lib/auth") return { requireOrganization: async () => ({ supabase, organizationId: "test-organization", role: "owner" }) };
    if (name === "@/lib/format") return {};
    if (name === "@/lib/offline-mode") return { offlineModeEnabled: false };
    if (name === "@/lib/region") return { getOrganizationTimezone: async () => "Europe/Berlin" };
    if (name === "@/modules/work-reports/report-entry") return {
      selectReportOrder: (id: string | undefined) => ({ orderId: "", unavailable: Boolean(id) }),
      matchesReportSearch: () => true,
    };
    if (name === "@/modules/work-reports/work-time") return {};
    if (name === "@/modules/ai/providers/openai-compatible") return { isExternalAiConfigured: () => false };
    if (name === "@/components/work-reports/report-ai-assistant") return { ReportAiAssistant: () => null };
    if (name === "@/components/work-reports/work-time-fields") return { WorkTimeFields: () => null };
    return require(name);
  }
  runInNewContext(js, { exports, require: mockedRequire, console: { error() {} } });
  assert.ok(exports.default);
  return () => exports.default!({ searchParams: Promise.resolve(searchParams) });
}

test("missing findings migration is shown clearly instead of a server error overlay", async () => {
  const page = pageWithReportError({ code: "42703", message: "column work_reports.findings does not exist" });
  const html = renderToStaticMarkup(await page());
  assert.match(html, /role="alert"/);
  assert.match(html, /027_work_report_findings\.sql/);
  assert.match(html, /lade diese Seite danach erneut/);
});

test("unrelated database errors still fail explicitly", async () => {
  const page = pageWithReportError({ code: "42703", message: "column work_reports.other does not exist" });
  await assert.rejects(page(), /Arbeitsberichte und verfügbare Aufträge konnten nicht geladen werden/);
});

test("the report search precedes the collapsed creation form", async () => {
  const html = renderToStaticMarkup(await pageWithReportError(null)());
  assert.ok(html.indexOf('id="work-report-search"') < html.indexOf("Arbeitsbericht erstellen"));
  assert.match(html, /<details><summary[^>]*>Arbeitsbericht erstellen/);
});

test("a report creation link with an order opens the form", async () => {
  const html = renderToStaticMarkup(await pageWithReportError(null, { orderId: "requested-order" })());
  assert.match(html, /<details open=""><summary[^>]*>Arbeitsbericht erstellen/);
  assert.match(html, /angefragte Auftrag ist nicht verfügbar/);
});
