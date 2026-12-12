import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { loadAnalytics } from "./metrics.ts";

const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const firstId = "00000000-0000-4000-8000-000000000001";
const secondId = "00000000-0000-4000-8000-000000000002";
const now = new Date("2026-12-06T12:00:00Z");

function fixture(failCounts = false, empty = false) {
  const requests: { url: URL; method: string }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const method = init?.method ?? "GET";
    requests.push({ url, method });
    if (method === "HEAD") {
      return new Response(null, { status: failCounts ? 500 : 200, headers: failCounts ? {} : { "content-range": "0-4/5" } });
    }
    if (url.searchParams.get("select") === "created_at") {
      return Response.json(empty ? null : { created_at: "2026-12-01T00:00:00Z" });
    }
    if (url.searchParams.get("select") === "completed_at") {
      return Response.json(empty ? null : { completed_at: "2026-12-01T01:00:00Z" });
    }
    const cursor = url.searchParams.get("id");
    const rows = cursor === `gt.${secondId}` ? [] : cursor === `gt.${firstId}`
      ? [{ id: secondId, created_at: "2026-12-01T00:00:00Z", completed_at: "2026-12-01T03:00:00Z" }]
      : [{ id: firstId, created_at: "2026-12-01T00:00:00Z", completed_at: "2026-12-01T01:00:00Z" }];
    return Response.json(rows);
  };
  const client = createClient("https://test.invalid", "synthetic-test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetcher },
  });
  return { client, requests };
}

test("analytics scopes every query, requests analyzed email counts and reads every lead-time page", async () => {
  const { client, requests } = fixture();
  const result = await loadAnalytics(client, org, "Europe/Berlin", "7d", now);
  assert.equal(result.created, 5);
  assert.equal(result.analyzedEmails, 5);
  assert.deepEqual(result.leadTime, { hours: 2, samples: 2, invalid: 0 });
  assert.equal(result.timeline.length, 7);
  assert.equal(result.timeline.reduce((sum, item) => sum + item.created, 0), 2);
  assert.equal(result.timeline.reduce((sum, item) => sum + item.completed, 0), 2);
  assert.equal(result.timeline[1].created, 2);
  assert.equal(result.timeline[1].completed, 2);
  assert.ok(requests.every(({ url }) => url.searchParams.get("organization_id") === `eq.${org}`));
  const analyzed = requests.filter(({ url }) => (url.searchParams.get("select") ?? "").includes("analysis:"));
  assert.equal(analyzed.length, 2);
  for (const { url } of analyzed) {
    assert.match(url.searchParams.get("select") ?? "", /ai_runs_organization_email_fkey!inner/);
    assert.equal(url.searchParams.get("analysis.organization_id"), `eq.${org}`);
    assert.equal(url.searchParams.get("analysis.status"), "eq.completed");
  }
  const leadTimePages = requests.filter(({ method, url }) => method === "GET" && url.searchParams.get("select") === "id,created_at,completed_at");
  assert.equal(leadTimePages.length, 3);
  assert.equal(leadTimePages[2].url.searchParams.get("id"), `gt.${secondId}`);
  const nonOverdue = requests.filter(({ url }) => url.searchParams.has("or"));
  assert.equal(nonOverdue.length, 2);
  for (const { url } of nonOverdue) {
    assert.equal(url.searchParams.get("or"), "(requested_date.is.null,requested_date.gte.2026-12-06)");
    assert.equal(url.searchParams.get("is_archived"), "eq.false");
    assert.deepEqual(url.searchParams.getAll("created_at"), ["lt.2026-12-06T12:00:00.000Z", "gte.2026-11-29T12:00:00.000Z"]);
  }
  const periodOverdue = requests.find(({ url }) => url.searchParams.get("requested_date") === "lt.2026-12-06" && url.searchParams.has("created_at"));
  assert.equal(periodOverdue?.url.searchParams.get("status"), "in.(new,in_progress)");
  assert.equal(periodOverdue?.url.searchParams.get("is_archived"), "eq.false");
});

test("all-time chart uses actual earliest order and handles an empty history", async () => {
  const { client } = fixture();
  const result = await loadAnalytics(client, org, "UTC", "all", now);
  assert.equal(result.timeline.length, 6);
  assert.equal(result.timeline[0].start, "2026-12-01T00:00:00.000Z");
  assert.equal(result.timeline.reduce((sum, item) => sum + item.created, 0), 2);
  assert.equal(result.timeline.reduce((sum, item) => sum + item.completed, 0), 2);
  const empty = await loadAnalytics(fixture(false, true).client, org, "UTC", "all", now);
  assert.deepEqual(empty.timeline, []);
  assert.equal(empty.leadTime.hours, null);
});

test("missing exact counts fail explicitly instead of showing zero", async () => {
  const { client } = fixture(true);
  await assert.rejects(loadAnalytics(client, org, "UTC", "7d", now), /nicht vollständig geladen/);
});

test("analytics counts use the selected organization for two independent datasets", async () => {
  const otherOrg = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const client = createClient("https://test.invalid", "synthetic-test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      const records = [org, org, otherOrg, otherOrg, otherOrg];
      const filter = url.searchParams.get("organization_id");
      const count = records.filter((id) => !filter || filter === `eq.${id}`).length;
      if (init?.method === "HEAD") {
        return new Response(null, { headers: { "content-range": `0-${count - 1}/${count}` } });
      }
      return Response.json([]);
    } },
  });
  const a = await loadAnalytics(client, org, "UTC", "7d", now);
  const b = await loadAnalytics(client, otherOrg, "UTC", "7d", now);
  assert.equal(a.created, 2);
  assert.equal(b.created, 3);
});
