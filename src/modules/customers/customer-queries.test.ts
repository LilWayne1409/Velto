import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { customerDocumentsQuery } from "./customer-documents.ts";
import { customerReportsQuery } from "./customer-reports.ts";
import { pageRange } from "./pagination.ts";

test("customer document query filters all association paths in one paginated tenant-scoped query", async () => {
  let captured: URL | undefined;
  const supabase = createClient("http://localhost:54321", "test-key", {
    global: { fetch: async (input) => {
      captured = new URL(String(input));
      return Response.json([]);
    } },
  });
  const range = pageRange(4);
  const { error } = await customerDocumentsQuery(supabase, "tenant", "customer")
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .range(range.start, range.end);
  assert.equal(error, null);
  assert.ok(captured);
  const params = captured.searchParams;
  assert.equal(params.get("organization_id"), "eq.tenant");
  assert.equal(params.get("property_match.customer_id"), "eq.customer");
  assert.equal(params.get("order_match.customer_id"), "eq.customer");
  assert.equal(params.get("or"), "(customer_id.eq.customer,property_match.not.is.null,order_match.not.is.null)");
  assert.match(params.get("select") ?? "", /property_match:properties!documents_organization_property_fkey\(\)/);
  assert.match(params.get("select") ?? "", /order_match:orders!documents_organization_order_fkey\(\)/);
  assert.equal(params.get("order"), "created_at.desc,id.desc");
  assert.equal(params.get("offset"), "60");
  assert.equal(params.get("limit"), "21");
});

test("reports query joins all customer orders independently of the visible orders page", async () => {
  let captured: URL | undefined;
  const supabase = createClient("http://localhost:54321", "test-key", {
    global: { fetch: async (input) => {
      captured = new URL(String(input));
      return Response.json([]);
    } },
  });
  const range = pageRange(4);
  const { error } = await customerReportsQuery(supabase, "tenant", "customer").range(range.start, range.end);
  assert.equal(error, null);
  assert.ok(captured);
  const params = captured.searchParams;
  assert.match(params.get("select") ?? "", /orders!work_reports_organization_order_fkey!inner/);
  assert.equal(params.get("organization_id"), "eq.tenant");
  assert.equal(params.get("order.customer_id"), "eq.customer");
  assert.equal(params.get("order"), "report_date.desc,id.desc");
  assert.equal(params.get("offset"), "60");
  assert.equal(params.get("limit"), "21");
});
