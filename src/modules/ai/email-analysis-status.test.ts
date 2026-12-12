import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { prepareEmailAnalysis } from "./email-analysis-status.ts";

function fixture(t: TestContext, initialStatus: string | null = null) {
  const state = {
    status: initialStatus,
    inserts: 0,
    schedules: 0,
    getError: false,
    concurrentStatus: null as string | null,
  };
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(url.hostname, "supabase.test");
    assert.equal(url.pathname, "/rest/v1/email_ai_jobs");
    if (init?.method === "POST") {
      assert.equal(url.searchParams.get("on_conflict"), "organization_id,email_id");
      assert.match(new Headers(init.headers).get("prefer") ?? "", /resolution=ignore-duplicates/);
      const body = JSON.parse(String(init.body));
      assert.equal(body.organization_id, "org-a");
      assert.equal(body.email_id, "email-a");
      if (state.concurrentStatus) state.status = state.concurrentStatus;
      if (!state.status) {
        state.status = "queued";
        state.inserts += 1;
      }
      return new Response(null, { status: 201 });
    }
    assert.equal(url.searchParams.get("organization_id"), "eq.org-a");
    assert.equal(url.searchParams.get("email_id"), "eq.email-a");
    if (state.getError) {
      return new Response(JSON.stringify({ code: "42501" }), { status: 403 });
    }
    return new Response(JSON.stringify(state.status ? [{ status: state.status }] : []), { status: 200 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  const run = (options: Partial<{ hasDraft: boolean; emailFailed: boolean; canAnalyze: boolean }> = {}) =>
    prepareEmailAnalysis(client, {
      organizationId: "org-a",
      emailId: "email-a",
      hasDraft: false,
      emailFailed: false,
      canAnalyze: true,
      ...options,
    }, (organizationId, emailId) => {
      assert.equal(organizationId, "org-a");
      assert.equal(emailId, "email-a");
      state.schedules += 1;
    });
  return { state, run };
}

test("missing job is created once and scheduled when opening an email", async (t) => {
  const { state, run } = fixture(t);
  assert.equal(await run(), "queued");
  assert.equal(await run(), "queued");
  assert.equal(state.inserts, 1);
  assert.equal(state.schedules, 2);
});

test("running, completed and failed jobs are never automatically restarted", async (t) => {
  const { state, run } = fixture(t);
  for (const status of ["processing", "completed", "failed"]) {
    state.status = status;
    assert.equal(await run(), status);
  }
  assert.equal(state.inserts, 0);
  assert.equal(state.schedules, 0);
});

test("disabled consent prevents scheduling while keeping a waiting job", async (t) => {
  const { state, run } = fixture(t);
  assert.equal(await run({ canAnalyze: false }), "queued");
  assert.equal(state.inserts, 1);
  assert.equal(state.schedules, 0);
});

test("a concurrent claim is not overwritten or scheduled after the upsert", async (t) => {
  const { state, run } = fixture(t);
  state.concurrentStatus = "processing";
  assert.equal(await run(), "processing");
  assert.equal(state.inserts, 0);
  assert.equal(state.schedules, 0);
});

test("existing drafts and failed emails do not generate or schedule new jobs", async (t) => {
  const { state, run } = fixture(t);
  assert.equal(await run({ hasDraft: true }), "completed");
  assert.equal(await run({ emailFailed: true }), "failed");
  assert.equal(state.inserts, 0);
  assert.equal(state.schedules, 0);
});

test("unexpected job statuses are reported instead of scheduling analysis", async (t) => {
  const { state, run } = fixture(t, "unknown");
  await assert.rejects(run(), /Status der automatischen Analyse ist ungültig/);
  assert.equal(state.schedules, 0);
});

test("job lookup errors are surfaced and never schedule analysis", async (t) => {
  const { state, run } = fixture(t);
  t.mock.method(console, "error", () => {});
  state.getError = true;
  await assert.rejects(run(), /Status der automatischen Analyse konnte nicht geladen werden/);
  assert.equal(state.schedules, 0);
});
