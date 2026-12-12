import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { approveReviewedReply, ReplyApprovalError, replyApprovalSchema } from "./reply-approval.ts";

const request = {
  replyDraftId: "11111111-1111-4111-8111-111111111111",
  expectedBody: "Geprüfte Antwort.",
};

test("reply approval requires the exact reviewed text", () => {
  assert.equal(replyApprovalSchema.safeParse({ replyDraftId: request.replyDraftId }).success, false);
  assert.equal(replyApprovalSchema.safeParse({ ...request, expectedBody: "" }).success, false);
  assert.equal(replyApprovalSchema.safeParse(request).success, true);
});

test("reply approval sends the reviewed text to the checked database function", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(url.hostname, "supabase.test");
    assert.equal(url.pathname, "/rest/v1/rpc/approve_email_reply_checked");
    assert.deepEqual(JSON.parse(String(init?.body)), {
      p_reply_id: request.replyDraftId,
      p_expected_body: request.expectedBody,
    });
    return new Response(JSON.stringify("approved"), { status: 200 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  await approveReviewedReply(client, request);
});

test("stale drafts, missing migration, and unexpected responses never report approval", async (t) => {
  let response = new Response(JSON.stringify({ code: "P0001", message: "private content" }), { status: 400 });
  t.mock.method(globalThis, "fetch", async () => response);
  t.mock.method(console, "error", () => {});
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  await assert.rejects(approveReviewedReply(client, request), (error: unknown) =>
    error instanceof ReplyApprovalError && error.httpStatus === 409 && !error.message.includes("private content"));

  response = new Response(JSON.stringify({ code: "PGRST202" }), { status: 404 });
  await assert.rejects(approveReviewedReply(client, request), (error: unknown) =>
    error instanceof ReplyApprovalError && error.httpStatus === 503 && error.message.includes("Migration 024"));

  response = new Response(JSON.stringify("unexpected"), { status: 200 });
  await assert.rejects(approveReviewedReply(client, request), /nicht bestätigt/);
});
