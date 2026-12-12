import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { processQueuedEmailAnalyses } from "./email-analysis-queue.ts";

test("queue dispatches stored jobs and safely marks skipped jobs without overwriting a new claim", async (t) => {
  const requests: Array<{ url: URL; method: string; body: unknown }> = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? "GET";
    requests.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (method === "GET") return new Response(JSON.stringify([
      { organization_id: "org-a", email_id: "email-a", status: "queued", started_at: null },
    ]), { status: 200 });
    return new Response(null, { status: 204 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  const run = t.mock.fn(async (_client, input) => {
    assert.equal(input.organizationId, "org-a");
    assert.equal(input.emailId, "email-a");
    assert.equal(input.trigger, "automatic");
    return { status: "skipped" as const, reason: "consent_disabled" as const };
  });
  await processQueuedEmailAnalyses(client, run, new Date("2025-01-01T00:00:00Z"));
  assert.equal(run.mock.callCount(), 1);
  assert.match(requests[0].url.searchParams.get("or") ?? "", /status\.eq\.queued/);
  assert.equal(requests[1].url.searchParams.get("status"), "eq.queued");
  assert.equal(requests[1].url.searchParams.get("organization_id"), "eq.org-a");
  assert.deepEqual((requests[1].body as { status: string }).status, "failed");
});
