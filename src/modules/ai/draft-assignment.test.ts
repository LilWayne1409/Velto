import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { DraftAssignmentError, saveDraftAssignment } from "./draft-assignment.ts";

const emailId = "11111111-1111-4111-8111-111111111111";
const customerId = "22222222-2222-4222-8222-222222222222";
const propertyId = "33333333-3333-4333-8333-333333333333";

test("assignment uses the tenant-scoped atomic RPC and verifies its result", async (t) => {
  const calls: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(url.hostname, "supabase.test");
    assert.equal(url.pathname, "/rest/v1/rpc/assign_email_review");
    const body = JSON.parse(String(init?.body));
    calls.push(body);
    return new Response(JSON.stringify({
      emailId,
      customerId: body.customer_uuid,
      customerName: body.customer_uuid ? "Kunde A" : null,
      propertyId: body.property_uuid,
      propertyName: body.property_uuid ? "Einsatzort A" : null,
    }), { status: 200 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  const result = await saveDraftAssignment(client, "org-a", { draftId: "draft", customerId, propertyId });
  assert.equal(result.customerName, "Kunde A");
  assert.equal(result.propertyName, "Einsatzort A");
  assert.deepEqual(calls[0], { org_uuid: "org-a", draft_uuid: "draft", customer_uuid: customerId, property_uuid: propertyId });
  const cleared = await saveDraftAssignment(client, "org-a", { draftId: "draft", customerId: null, propertyId: null });
  assert.equal(cleared.customerId, null);
  assert.equal(cleared.propertyId, null);
  await assert.rejects(saveDraftAssignment(client, "org-a", { draftId: "draft", customerId: null, propertyId }), DraftAssignmentError);
});

test("assignment reports database errors and missing migration without success", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    new Response(JSON.stringify({ code: "PGRST202" }), { status: 404 }));
  t.mock.method(console, "error", () => {});
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  await assert.rejects(
    saveDraftAssignment(client, "org-a", { draftId: "draft", customerId, propertyId: null }),
    /Migration 023/,
  );
});
