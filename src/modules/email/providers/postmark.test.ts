import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { PostmarkInboundProvider } from "./postmark.ts";

test("Postmark webhook accepts only configured Basic Auth credentials", async () => {
  const previousUsername = process.env.POSTMARK_INBOUND_USERNAME;
  const previousPassword = process.env.POSTMARK_INBOUND_PASSWORD;
  process.env.POSTMARK_INBOUND_USERNAME = "velto-webhook";
  process.env.POSTMARK_INBOUND_PASSWORD = "a-long-test-password";

  try {
    const provider = new PostmarkInboundProvider();
    const validAuthorization = `Basic ${Buffer.from(
      "velto-webhook:a-long-test-password",
    ).toString("base64")}`;
    const invalidAuthorization = `Basic ${Buffer.from(
      "velto-webhook:wrong-password",
    ).toString("base64")}`;

    assert.equal(
      await provider.verifyRequest(
        new Request("https://example.test", {
          headers: { authorization: validAuthorization },
        }),
        "{}",
      ),
      true,
    );
    assert.equal(
      await provider.verifyRequest(
        new Request("https://example.test", {
          headers: { authorization: invalidAuthorization },
        }),
        "{}",
      ),
      false,
    );
  } finally {
    if (previousUsername === undefined) {
      delete process.env.POSTMARK_INBOUND_USERNAME;
    } else {
      process.env.POSTMARK_INBOUND_USERNAME = previousUsername;
    }
    if (previousPassword === undefined) {
      delete process.env.POSTMARK_INBOUND_PASSWORD;
    } else {
      process.env.POSTMARK_INBOUND_PASSWORD = previousPassword;
    }
  }
});

test("Postmark adapter normalizes message headers and preserves provider id", () => {
  const provider = new PostmarkInboundProvider();
  const email = provider.parsePayload({
    From: "sender@example.com",
    ToFull: [{ Email: "company@inbox.velto.de" }],
    MessageID: "postmark-message-id",
    Date: "Thu, 4 Dec 2026 18:00:00 +0100",
    Subject: "Service request",
    TextBody: "Please repair the hallway light.",
    Headers: [
      { Name: "Message-ID", Value: "<request@example.com>" },
      { Name: "In-Reply-To", Value: "<previous@example.com>" },
      {
        Name: "References",
        Value: "<first@example.com> <previous@example.com>",
      },
    ],
    Attachments: [],
  });

  assert.equal(email.providerMessageId, "postmark-message-id");
  assert.equal(email.from, "sender@example.com");
  assert.deepEqual(email.to, ["company@inbox.velto.de"]);
  assert.equal(email.messageId, "<request@example.com>");
  assert.equal(email.inReplyTo, "<previous@example.com>");
  assert.deepEqual(email.references, [
    "<first@example.com>",
    "<previous@example.com>",
  ]);
});
