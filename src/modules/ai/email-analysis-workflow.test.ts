import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import {
  createAdminClient,
  SupabaseAdminConfigurationError,
} from "../../lib/supabase/admin.ts";
import { EmailAnalysisWorkflowError, runEmailAnalysis } from "./email-analysis-workflow.ts";

const analysis = {
  classification: "new_order",
  title: "Beleuchtung prüfen",
  description: "Beleuchtung ausgefallen",
  priority: "normal",
  priority_reason: "Es wird eine reguläre Prüfung angefragt.",
  priority_uncertain: true,
  missing_information: [],
  reply_draft: "Wir prüfen Ihre Anfrage.",
  confidence: 0.8,
  signals: { explicit_order_intent: true, conflicting_information: false },
};

test("missing server service key produces a specific configuration error", (t) => {
  const original = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  t.after(() => {
    if (original === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = original;
  });
  assert.throws(createAdminClient, (error: unknown) =>
    error instanceof SupabaseAdminConfigurationError && /Service-Role-Key fehlt/.test(error.message));
});

function fixture(t: TestContext) {
  const originalEnv = {
    AI_EXTERNAL_PROCESSING_ENABLED: process.env.AI_EXTERNAL_PROCESSING_ENABLED,
    AI_PROVIDER_API_KEY: process.env.AI_PROVIDER_API_KEY,
    AI_PROVIDER_BASE_URL: process.env.AI_PROVIDER_BASE_URL,
    AI_PROVIDER_MODEL: process.env.AI_PROVIDER_MODEL,
  };
  Object.assign(process.env, {
    AI_EXTERNAL_PROCESSING_ENABLED: "true",
    AI_PROVIDER_API_KEY: "synthetic-test-key",
    AI_PROVIDER_BASE_URL: "https://openrouter.ai/api/v1",
    AI_PROVIDER_MODEL: "test-model",
  });
  t.after(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const state: {
    consent: boolean;
    revokeAtRecheck: boolean;
    consentReads: number;
    consentErrorAtRead: number;
    emailLookupError: boolean;
    emailFailureMessage: string | null;
    providerCalls: number;
    providerEmail: string | null;
    providerResult: "success" | "http" | "invalid-schema" | "invalid-json" | "missing-priority-reason";
    failDraftInsert: boolean;
    failEmailUpdate: boolean;
    runs: Array<Record<string, unknown>>;
    draft: Record<string, unknown> | null;
    jobStatus: string | null;
  } = {
    consent: true,
    revokeAtRecheck: false,
    consentReads: 0,
    consentErrorAtRead: 0,
    emailLookupError: false,
    emailFailureMessage: null,
    providerCalls: 0,
    providerEmail: null,
    providerResult: "success",
    failDraftInsert: false,
    failEmailUpdate: false,
    runs: [],
    draft: null,
    jobStatus: null,
  };

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });

  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? "GET";
    if (url.hostname === "openrouter.ai") {
      state.providerCalls += 1;
      if (state.providerResult === "http") return json({ error: "private" }, 429);
      const content = state.providerResult === "invalid-json"
        ? "{invalid"
        : JSON.stringify(state.providerResult === "invalid-schema"
          ? { classification: "wrong" }
          : { ...analysis, customer_email: state.providerEmail,
              ...(state.providerResult === "missing-priority-reason" ? { priority_reason: null } : {}) });
      return json({ choices: [{ message: { content } }] });
    }
    assert.equal(url.hostname, "supabase.test");
    const table = url.pathname.split("/").pop();
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    if (table === "claim_email_ai_job") {
      state.jobStatus = "processing";
      return json(true);
    }
    if (table === "organizations") {
      state.consentReads += 1;
      if (state.consentReads === state.consentErrorAtRead) {
        return json({ code: "42501", message: "private details" }, 403);
      }
      const consent = state.revokeAtRecheck && state.consentReads > 1 ? false : state.consent;
      return json([{ external_ai_processing_consent: consent }]);
    }
    if (table === "emails" && method === "GET") {
      if (state.emailLookupError) return json({ code: "42501", message: "private details" }, 403);
      return json([{
        id: "email-1",
        organization_id: "org-1",
        from_address: "sender@example.test",
        subject: "Test",
        text_body: "Synthetic body",
        classification: null,
        customer_id: null,
        order_id: null,
      }]);
    }
    if (table === "order_drafts" && method === "GET") {
      return json(state.draft ? [state.draft] : []);
    }
    if (table === "customers") return json([]);
    if (table === "ai_runs" && method === "POST") {
      const run = { ...body, id: `run-${state.runs.length + 1}` };
      state.runs.push(run);
      return json(run, 201);
    }
    if (table === "ai_runs" && method === "PATCH") {
      Object.assign(state.runs[state.runs.length - 1], body);
      return new Response(null, { status: 204 });
    }
    if (table === "order_drafts" && (method === "POST" || method === "PATCH")) {
      if (state.failDraftInsert) return json({ code: "23505" }, 409);
      state.draft = { ...state.draft, ...body, id: "draft-1" };
      return json(state.draft, method === "POST" ? 201 : 200);
    }
    if (table === "email_ai_jobs" && method === "PATCH") {
      state.jobStatus = body.status;
      return new Response(null, { status: 204 });
    }
    if (table === "emails" && method === "PATCH") {
      if (body.processing_status === "failed") state.emailFailureMessage = body.processing_error;
      if (state.failEmailUpdate && body.processing_status !== "failed") {
        return json({ code: "23505" }, 409);
      }
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected mocked request: ${table} ${method}`);
  });

  const client = createClient("https://supabase.test", "synthetic-service-key", {
    auth: { persistSession: false },
  });
  const run = (replaceRejectedDraft = false, trigger: "manual" | "automatic" = "manual") => runEmailAnalysis(client, {
    organizationId: "org-1",
    emailId: "email-1",
    userId: "user-1",
    trigger,
    replaceRejectedDraft,
  });
  return { state, run };
}

test("manual analysis uses organization consent and returns the review drafts", async (t) => {
  const { state, run } = fixture(t);
  const result = await run();
  assert.equal(result.status, "completed");
  if (result.status !== "completed") return;
  assert.equal(result.replyDraft, analysis.reply_draft);
  assert.equal(result.draft.title, analysis.title);
  assert.equal(result.draft.originalPriority, analysis.priority);
  assert.equal(result.draft.priorityReason, analysis.priority_reason);
  assert.equal(result.draft.priorityUncertain, true);
  assert.equal(result.draft.suggestions.customerEmail, "sender@example.test");
  assert.equal(state.runs[0].status, "completed");
  assert.equal((state.runs[0].output_json as typeof analysis).priority_reason, analysis.priority_reason);
  assert.equal((state.runs[0].output_json as typeof analysis).priority_uncertain, true);
  assert.equal(state.jobStatus, "completed");
});

test("missing priority explanation fails without a draft and can be retried", async (t) => {
  const { state, run } = fixture(t);
  state.providerResult = "missing-priority-reason";
  await assert.rejects(run(), /erwarteten Format/);
  assert.equal(state.draft, null);
  assert.equal(state.jobStatus, "failed");
  assert.equal(state.runs[0].status, "failed");
  state.providerResult = "success";
  assert.equal((await run()).status, "completed");
});

test("recognized contact email is returned instead of the sender when provided", async (t) => {
  const { state, run } = fixture(t);
  state.providerEmail = "kontakt@example.test";
  const result = await run(false, "automatic");
  assert.equal(result.status, "completed");
  if (result.status !== "completed") return;
  assert.equal(result.draft.suggestions.customerEmail, "kontakt@example.test");
});

test("automatic analysis runs once and skips an already analyzed email", async (t) => {
  const { state, run } = fixture(t);
  assert.equal((await run(false, "automatic")).status, "completed");
  assert.equal((await run(false, "automatic")).status, "skipped");
  assert.equal(state.providerCalls, 1);
});

test("automatic analysis does not call the provider without consent", async (t) => {
  const { state, run } = fixture(t);
  state.consent = false;
  assert.equal((await run(false, "automatic")).status, "skipped");
  assert.equal(state.providerCalls, 0);
});

test("disabled consent blocks manual analysis and reanalysis", async (t) => {
  const { state, run } = fixture(t);
  state.consent = false;
  await assert.rejects(run(true), (error: unknown) =>
    error instanceof EmailAnalysisWorkflowError && error.httpStatus === 403);
  assert.equal(state.providerCalls, 0);
  assert.equal(state.consentReads, 1);
});

test("consent database permission error is logged safely and blocks processing", async (t) => {
  const { state, run } = fixture(t);
  const logged = t.mock.method(console, "error", () => {});
  state.consentErrorAtRead = 1;
  await assert.rejects(run(), /Service-Role-Berechtigung/);
  assert.equal(state.providerCalls, 0);
  const log = JSON.stringify(logged.mock.calls.map((call) => call.arguments));
  assert.match(log, /consent_lookup_failed/);
  assert.match(log, /42501/);
  assert.match(log, /upstreamStatus=403/);
  assert.doesNotMatch(log, /private details|synthetic-test-key|Synthetic body/);
});

test("automatic email lookup failure is logged safely and marked for retry", async (t) => {
  const { state, run } = fixture(t);
  const logged = t.mock.method(console, "error", () => {});
  state.emailLookupError = true;
  await assert.rejects(run(false, "automatic"), /Leserechte prüfen/);
  assert.equal(state.providerCalls, 0);
  assert.match(state.emailFailureMessage ?? "", /erneut versuchen/);
  const log = JSON.stringify(logged.mock.calls.map((call) => call.arguments));
  assert.match(log, /stage=email_lookup_failed code=42501 upstreamStatus=403/);
  assert.doesNotMatch(log, /private details|synthetic-test-key|Synthetic body/);
  state.emailLookupError = false;
  assert.equal((await run()).status, "completed");
  assert.equal(state.providerCalls, 1);
});

test("consent recheck permission error fails closed before contacting provider", async (t) => {
  const { state, run } = fixture(t);
  const logged = t.mock.method(console, "error", () => {});
  state.consentErrorAtRead = 2;
  await assert.rejects(run(), /Freigabe des Unternehmens konnte nicht erneut geprüft werden/);
  assert.equal(state.providerCalls, 0);
  assert.equal(state.jobStatus, "failed");
  assert.match(JSON.stringify(logged.mock.calls.map((call) => call.arguments)), /consent_recheck_failed/);
});

test("revoked consent at the final check blocks the external call", async (t) => {
  const { state, run } = fixture(t);
  state.revokeAtRecheck = true;
  await assert.rejects(run(true), /Organisationsfreigabe wurde deaktiviert/);
  assert.equal(state.providerCalls, 0);
  assert.equal(state.jobStatus, "failed");
});

test("automatic analysis is also blocked by a revoked organization consent", async (t) => {
  const { state, run } = fixture(t);
  state.revokeAtRecheck = true;
  assert.equal((await run(false, "automatic")).status, "skipped");
  assert.equal(state.providerCalls, 0);
  assert.equal(state.jobStatus, "failed");
});

test("provider failure is reported, stored as failed, and can be retried", async (t) => {
  const { state, run } = fixture(t);
  const logged = t.mock.method(console, "error", () => {});
  state.providerResult = "http";
  await assert.rejects(run(), /Anfrage abgelehnt/);
  assert.equal(state.runs[0].status, "failed");
  assert.equal(state.jobStatus, "failed");
  const log = JSON.stringify(logged.mock.calls.map((call) => call.arguments));
  assert.match(log, /provider_http_error/);
  assert.doesNotMatch(log, /synthetic-test-key|Synthetic body|private/);
  state.providerResult = "success";
  assert.equal((await run()).status, "completed");
  assert.equal(state.providerCalls, 2);
});

test("email update failure leaves no successful run or draft and permits a retry", async (t) => {
  const { state, run } = fixture(t);
  state.failEmailUpdate = true;
  await assert.rejects(run(), /E-Mail-Status konnte nicht aktualisiert werden/);
  assert.equal(state.runs[0].status, "failed");
  assert.equal(state.draft, null);
  assert.equal(state.jobStatus, "failed");
  state.failEmailUpdate = false;
  assert.equal((await run()).status, "completed");
});

test("invalid model JSON and schema never produce a successful run", async (t) => {
  const { state, run } = fixture(t);
  state.providerResult = "invalid-json";
  await assert.rejects(run(), /kein gültiges JSON/);
  state.providerResult = "invalid-schema";
  await assert.rejects(run(), /erwarteten Format/);
  assert.equal(state.runs.every((run) => run.status === "failed"), true);
  assert.equal(state.draft, null);
});

test("draft storage failure does not mark the analysis successful and allows retry", async (t) => {
  const { state, run } = fixture(t);
  state.failDraftInsert = true;
  await assert.rejects(run(), /Auftragsentwurf konnte nicht gespeichert werden/);
  assert.equal(state.runs[0].status, "failed");
  assert.equal(state.jobStatus, "failed");
  state.failDraftInsert = false;
  assert.equal((await run()).status, "completed");
});
