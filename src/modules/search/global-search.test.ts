import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { parseSearchInput, parseSearchPage, searchCategories, searchCategory, searchFilter } from "./global-search.ts";

const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const user = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

test("validates search input and escapes PostgREST grammar and LIKE wildcards", () => {
  assert.equal(parseSearchInput("  Müller GmbH  ").query, "Müller GmbH");
  assert.ok(parseSearchInput("a").error);
  assert.ok(parseSearchInput("a*").error);
  assert.ok(parseSearchInput("ab\ncd").error);
  assert.ok(parseSearchInput(["a", "b"]).error);
  assert.equal(parseSearchPage("0"), null);
  assert.equal(parseSearchPage("3"), 3);
  assert.equal(
    searchFilter(["name"], 'A"),organization_id.eq.other,("x%_\\'),
    'name.ilike."%A\\"),organization\\\\_id.eq.other,(\\"x\\\\%\\\\_\\\\\\\\%"',
  );
});

test("searches every category within the organization and preserves report ownership and pagination", async () => {
  const requests: URL[] = [];
  const client = createClient("https://test.invalid", "synthetic-test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input) => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      requests.push(url);
      const table = url.pathname.split("/").pop();
      const data: Record<string, unknown> = {
        id: "synthetic-id", name: "Test", title: "Test", subject: "Test",
        report_date: "2026-01-01", order_number: "AUF-1",
      };
      return Response.json(table === "orders" ? Array.from({ length: 21 }, (_, id) => ({ ...data, id: String(id) })) : [data]);
    } },
  });
  const groups = await Promise.all(searchCategories.map((category) =>
    searchCategory(client, org, user, "employee", category, "Test", category === "orders" ? 2 : 1, 20)));
  assert.equal(groups.length, 5);
  assert.ok(requests.every((url) => url.searchParams.get("organization_id") === `eq.${org}`));
  const report = requests.find((url) => url.pathname.endsWith("/work_reports"));
  assert.equal(report?.searchParams.get("employee_id"), `eq.${user}`);
  const orders = requests.find((url) => url.pathname.endsWith("/orders"));
  assert.equal(orders?.searchParams.get("offset"), "20");
  assert.equal(orders?.searchParams.get("limit"), "21");
  assert.equal(orders?.searchParams.get("order"), "created_at.desc,id.desc");
  assert.equal(groups[1].results.length, 20);
  assert.equal(groups[1].hasMore, true);
  assert.equal(groups[1].results[0].href, "/orders/0");
});

test("manager report queries use tenant scope and failed searches do not return empty success", async () => {
  let url: URL | undefined;
  const client = createClient("https://test.invalid", "synthetic-test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input) => {
      url = new URL(input instanceof Request ? input.url : input.toString());
      return new Response(JSON.stringify({ code: "SYNTHETIC", message: "test failure" }), { status: 500, headers: { "content-type": "application/json" } });
    } },
  });
  await assert.rejects(searchCategory(client, org, user, "admin", "reports", "Test", 1, 5), /konnte nicht geladen werden/);
  assert.equal(url?.searchParams.get("organization_id"), `eq.${org}`);
  assert.equal(url?.searchParams.has("employee_id"), false);
});

test("search results stay separated for two organizations", async () => {
  const otherOrg = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const client = createClient("https://test.invalid", "synthetic-test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input) => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      const rows = [
        { organization_id: org, id: "a", name: "Test A", title: "Test A", subject: "Test A" },
        { organization_id: otherOrg, id: "b", name: "Test B", title: "Test B", subject: "Test B" },
      ];
      const filter = url.searchParams.get("organization_id");
      return Response.json(rows.filter((row) => !filter || filter === `eq.${row.organization_id}`));
    } },
  });
  for (const category of searchCategories) {
    const a = await searchCategory(client, org, user, "owner", category, "Test", 1, 20);
    const b = await searchCategory(client, otherOrg, user, "owner", category, "Test", 1, 20);
    assert.deepEqual(a.results.map((result) => result.id), ["a"]);
    assert.deepEqual(b.results.map((result) => result.id), ["b"]);
  }
});
