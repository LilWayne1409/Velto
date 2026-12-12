import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { propertyDocumentsQuery, propertyReportsQuery } from "./property-record.ts";
import { pageRange, parseCustomerPages, recordPageHref } from "../customers/pagination.ts";

test("site reports are restricted to the tenant and all visible orders for the site", async () => {
  let captured: URL | undefined;
  const supabase = createClient("http://localhost:54321", "test-key", {
    global: { fetch: async (input) => { captured = new URL(String(input)); return Response.json([]); } },
  });
  const range = pageRange(4);
  const { error } = await propertyReportsQuery(supabase, "tenant", "site").range(range.start, range.end);
  assert.equal(error, null);
  assert.ok(captured);
  assert.equal(captured.searchParams.get("organization_id"), "eq.tenant");
  assert.equal(captured.searchParams.get("order.property_id"), "eq.site");
  assert.match(captured.searchParams.get("select") ?? "", /orders!work_reports_organization_order_fkey!inner/);
  assert.equal(captured.searchParams.get("order"), "report_date.desc,id.desc");
  assert.equal(captured.searchParams.get("offset"), "60");
  assert.equal(captured.searchParams.get("limit"), "21");
});

test("site document lookup includes direct and order associations without cross-tenant queries", async () => {
  let captured: URL | undefined;
  const supabase = createClient("http://localhost:54321", "test-key", {
    global: { fetch: async (input) => { captured = new URL(String(input)); return Response.json([]); } },
  });
  const { error } = await propertyDocumentsQuery(supabase, "tenant", "site").eq("id", "document").maybeSingle();
  assert.equal(error, null);
  assert.ok(captured);
  assert.equal(captured.searchParams.get("organization_id"), "eq.tenant");
  assert.equal(captured.searchParams.get("id"), "eq.document");
  assert.equal(captured.searchParams.get("order_match.property_id"), "eq.site");
  assert.equal(captured.searchParams.get("or"), "(property_id.eq.site,order_match.not.is.null)");
  assert.match(captured.searchParams.get("select") ?? "", /orders!documents_organization_order_fkey/);
});

test("site pagination keeps other sections on their current pages", () => {
  const pages = parseCustomerPages({ ordersPage: "3", documentsPage: "2" });
  assert.ok(pages);
  assert.equal(recordPageHref("/properties/site", pages, "reportsPage", 4), "/properties/site?ordersPage=3&reportsPage=4&documentsPage=2#reportsPage");
});
