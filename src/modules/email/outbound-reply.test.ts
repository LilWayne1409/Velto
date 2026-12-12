import test from "node:test";
import assert from "node:assert/strict";
import { sendApprovedReply } from "./outbound-reply.ts";
import type { OutboundEmailProvider } from "./outbound-reply.ts";

test("reply provider is never called before explicit approval", async () => {
  let sendCalls = 0;
  const provider: OutboundEmailProvider = {
    id: "mock-outbound",
    async send() {
      sendCalls += 1;
      return { providerMessageId: "test-message" };
    },
  };

  await assert.rejects(
    sendApprovedReply(
      { status: "draft", approvedBy: null, approvedAt: null },
      provider,
      {
        to: "customer@example.test",
        subject: "Re: Anfrage",
        text: "Vielen Dank.",
        inReplyTo: null,
      },
    ),
    /ausdrücklich freigegeben/,
  );
  assert.equal(sendCalls, 0);
});

test("an explicitly approved reply can be handed to an outbound provider", async () => {
  const provider: OutboundEmailProvider = {
    id: "mock-outbound",
    async send(message) {
      assert.equal(message.to, "customer@example.test");
      return { providerMessageId: "test-message" };
    },
  };

  const result = await sendApprovedReply(
    {
      status: "approved",
      approvedBy: "user-id",
      approvedAt: "2026-12-05T00:00:00.000Z",
    },
    provider,
    {
      to: "customer@example.test",
      subject: "Re: Anfrage",
      text: "Vielen Dank.",
      inReplyTo: null,
    },
  );

  assert.deepEqual(result, { providerMessageId: "test-message" });
});
