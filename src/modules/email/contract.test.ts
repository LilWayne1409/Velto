import test from "node:test";
import assert from "node:assert/strict";
import { inboundEmailSchema } from "./contract.ts";

test("inbound email contract requires a provider message id and recipient", () => {
  const result = inboundEmailSchema.safeParse({
    providerMessageId: "provider-123",
    from: "sender@example.com",
    to: ["inbox@example.com"],
    receivedAt: "2026-12-04T17:00:00Z",
  });

  assert.equal(result.success, true);
});

test("inbound email contract rejects malformed senders and oversized attachments", () => {
  const result = inboundEmailSchema.safeParse({
    providerMessageId: "provider-123",
    from: "not-an-email",
    to: ["inbox@example.com"],
    receivedAt: "2026-12-04T17:00:00Z",
    attachments: [
      {
        filename: "too-large.pdf",
        mimeType: "application/pdf",
        byteSize: 20 * 1024 * 1024 + 1,
        contentBase64: "JVBERi0xLjQ=",
      },
    ],
  });

  assert.equal(result.success, false);
});
