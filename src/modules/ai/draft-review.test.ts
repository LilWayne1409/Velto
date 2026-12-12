import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { draftReviewSchema, saveDraftReview } from "./draft-review.ts";

const review = {
  draftId: "11111111-1111-4111-8111-111111111111",
  title: "Korrigierter Titel",
  description: "Korrigierte Beschreibung",
  priority: "high",
  missingInformation: ["Termin"],
  reviewed: {
    ai_run_id: "22222222-2222-4222-8222-222222222222",
    classification: "new_order",
    customerName: "Korrigierter Kunde",
    contactName: null,
    customerPhone: null,
    customerAddress: null,
    objectName: "Einsatzort",
    objectAddress: null,
  },
};

test("corrected analysis is validated and persisted for the current tenant and run", async (t) => {
  const parsed = draftReviewSchema.parse(review);
  const emailId = "33333333-3333-4333-8333-333333333333";
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(url.hostname, "supabase.test");
    assert.equal(url.pathname, "/rest/v1/rpc/save_email_analysis_review");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.org_uuid, "org-a");
    assert.equal(body.draft_uuid, review.draftId);
    assert.equal(body.run_uuid, review.reviewed.ai_run_id);
    assert.deepEqual(body.reviewed, review.reviewed);
    return new Response(JSON.stringify(emailId), { status: 200 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  assert.equal(await saveDraftReview(client, "org-a", parsed), emailId);
  assert.equal(draftReviewSchema.safeParse({ ...review, priority: "invalid" }).success, false);
  assert.equal(draftReviewSchema.safeParse({ ...review, reviewed: { ...review.reviewed, classification: "invalid" } }).success, false);
});

test("stale review and database errors do not report success", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    new Response(JSON.stringify({ code: "P0001" }), { status: 409 }));
  t.mock.method(console, "error", () => {});
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  await assert.rejects(saveDraftReview(client, "org-a", draftReviewSchema.parse(review)), /erneut analysiert/);
});
