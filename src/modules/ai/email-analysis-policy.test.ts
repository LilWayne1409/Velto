import test from "node:test";
import assert from "node:assert/strict";
import {
  canProcessExternalEmail,
  canReanalyzeDraft,
} from "./email-analysis-policy.ts";

test("external processing requires persisted organization consent", () => {
  assert.equal(
    canProcessExternalEmail({
      organizationConsent: false,
    }),
    false,
  );
});

test("organization consent enables external processing", () => {
  assert.equal(
    canProcessExternalEmail({
      organizationConsent: true,
    }),
    true,
  );
});

test("only explicitly confirmed rejected drafts may be replaced", () => {
  assert.equal(canReanalyzeDraft(null, false), true);
  assert.equal(canReanalyzeDraft("pending_review", true), false);
  assert.equal(canReanalyzeDraft("created", true), false);
  assert.equal(canReanalyzeDraft("rejected", false), false);
  assert.equal(canReanalyzeDraft("rejected", true), true);
});
