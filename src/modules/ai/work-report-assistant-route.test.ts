import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as helpers from "./work-report-assistant.ts";
import * as provider from "./providers/openai-compatible.ts";

const require = createRequire(import.meta.url);
const orgId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function fixture(options: { denied?: boolean; consent?: boolean; error?: string } = {}) {
  let calls = 0;
  let selectedOrg = "";
  const db = { from(table: string) {
    assert.equal(table, "organizations");
    return { select() { return this; }, eq(column: string, value: string) {
      assert.equal(column, "id"); selectedOrg = value; return this;
    }, async maybeSingle() {
      return options.error ? { data: null, error: { code: options.error } } : { data: { external_work_report_ai_consent: options.consent ?? true }, error: null };
    } };
  } };
  const js = ts.transpileModule(
    readFileSync(join(process.cwd(), "src", "app", "api", "ai", "suggest-work-report", "route.ts"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } },
  ).outputText;
  const exports: { POST?: (request: Request) => Promise<Response> } = {};
  function mockedRequire(name: string) {
    if (name === "@/lib/auth/api-manager") return { getApiManagerContext: async () => options.denied
      ? { response: Response.json({ error: "Verboten" }, { status: 403 }) }
      : { supabase: db, organizationId: orgId } };
    if (name === "@/modules/ai/providers/openai-compatible") return { ...provider, getOpenAiCompatibleProviderConfig: () => ({}) };
    if (name === "@/modules/ai/work-report-assistant") return { ...helpers, suggestWorkReport: async () => {
      calls++; return { findings: "", work_performed: "Geprüft", used_material: "", result: "", open_items: "" };
    } };
    return require(name);
  }
  runInNewContext(js, { exports, require: mockedRequire, Request, Response, URL, TextDecoder, console });
  assert.ok(exports.POST);
  return { post: exports.POST, calls: () => calls, selectedOrg: () => selectedOrg };
}

function request(body: string, origin = "https://velto.test") {
  return new Request("https://velto.test/api/ai/suggest-work-report", {
    method: "POST", headers: { origin, "content-type": "application/json" }, body,
  });
}
const valid = JSON.stringify({ notes: "Notiz", confirmed: true });

test("endpoint blocks cross-origin, unauthorized, unconfirmed and unconsented requests", async () => {
  const cross = fixture();
  assert.equal((await cross.post(request(valid, "https://other.test"))).status, 403);
  const denied = fixture({ denied: true });
  assert.equal((await denied.post(request(valid))).status, 403);
  const unconfirmed = fixture();
  assert.equal((await unconfirmed.post(request(JSON.stringify({ notes: "Notiz", confirmed: false })))).status, 400);
  const noConsent = fixture({ consent: false });
  assert.equal((await noConsent.post(request(valid))).status, 403);
  assert.equal(noConsent.selectedOrg(), orgId);
  assert.equal(cross.calls() + denied.calls() + unconfirmed.calls() + noConsent.calls(), 0);
});

test("endpoint checks the active tenant, rejects oversized bodies, and never saves a suggestion", async () => {
  const app = fixture();
  assert.equal((await app.post(request("x".repeat(48 * 1024 + 1)))).status, 413);
  assert.equal((await app.post(request(valid))).status, 200);
  assert.equal(app.selectedOrg(), orgId);
  assert.equal(app.calls(), 1);
  const missing = fixture({ error: "42703" });
  assert.equal((await missing.post(request(valid))).status, 503);
  assert.equal(missing.calls(), 0);
});
