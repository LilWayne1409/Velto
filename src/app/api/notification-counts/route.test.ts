import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);

function routeWithCounts(failingTable?: string) {
  const queries: Array<{ table: string; filters: Array<[string, unknown]>; exact: boolean }> = [];
  const supabase = {
    from(table: string) {
      const query = { table, filters: [] as Array<[string, unknown]>, exact: false };
      queries.push(query);
      return {
        select(_column: string, options: { count: string; head: boolean }) {
          query.exact = options.count === "exact" && options.head;
          return this;
        },
        eq(column: string, value: unknown) { query.filters.push([column, value]); return this; },
        is(column: string, value: unknown) { query.filters.push([column, value]); return this; },
        in(column: string, values: unknown[]) { query.filters.push([column, Array.from(values)]); return this; },
        then(resolve: (result: { count: number | null; error: { code: string } | null }) => void) {
          const entity = query.filters.find(([column]) => column === "entity_type")?.[1];
          resolve(table === failingTable
            ? { count: null, error: { code: "TEST" } }
            : { count: table === "emails" || table === "orders" || entity === "work_report" ? 1 : 12, error: null });
        },
      };
    },
  };
  const js = ts.transpileModule(
    readFileSync(join(process.cwd(), "src", "app", "api", "notification-counts", "route.ts"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
  ).outputText;
  const exports: { GET?: () => Promise<Response> } = {};
  function mockedRequire(name: string) {
    if (name === "@/lib/auth") return { requireOrganization: async () => ({ supabase, organizationId: "org-1", user: { id: "user-1" } }) };
    if (name === "next/server") return { NextResponse: { json: (body: object, init?: ResponseInit) => Response.json(body, init) } };
    return require(name);
  }
  runInNewContext(js, { exports, require: mockedRequire, console: { error() {} }, Promise });
  assert.ok(exports.GET);
  return { get: exports.GET, queries };
}

test("counts include incoming emails and new orders even without notifications", async () => {
  const { get, queries } = routeWithCounts("never");
  const response = await get();
  assert.deepEqual(await response.json(), { all: 12, email: 1, order: 1, workReport: 1 });
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(queries.length, 4);
  for (const query of queries) {
    assert.equal(query.exact, true);
    assert.deepEqual(query.filters[0], ["organization_id", "org-1"]);
  }
  for (const query of [queries[0], queries[3]]) {
    assert.equal(query.table, "notifications");
    assert.deepEqual(query.filters.slice(0, 3), [
      ["organization_id", "org-1"], ["user_id", "user-1"], ["read_at", null],
    ]);
  }
  assert.equal(queries[1].table, "emails");
  assert.deepEqual(queries[1].filters[1], ["processing_status", ["received", "needs_review"]]);
  assert.equal(queries[2].table, "orders");
  assert.deepEqual(queries[2].filters.slice(1), [["is_archived", false], ["status", "new"]]);
  assert.deepEqual(queries[3].filters[3], ["entity_type", "work_report"]);
});

test("notification count failures are reported rather than shown as zero", async () => {
  const { get } = routeWithCounts("emails");
  const response = await get();
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /nicht geladen/);
});
