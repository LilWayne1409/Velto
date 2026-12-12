import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createClient } from "@supabase/supabase-js";
import { MockInboundProvider } from "./providers/mock.ts";
import {
  processInboundEmail,
  createSupabaseInboundEmailStore,
  type AttachmentRecord,
  type InboundEmailRecord,
  type InboundEmailStore,
} from "./inbound-processor.ts";

class MemoryInboundStore implements InboundEmailStore {
  readonly organizationAddress = "firma@velto.local";
  readonly organizationId = "org-local";
  readonly storedEmails = new Map<string, InboundEmailRecord & { id: string }>();
  readonly attachments: AttachmentRecord[] = [];
  readonly uploadedFiles: string[] = [];
  readonly emailStatuses = new Map<string, string>();

  async resolveOrganization(recipients: string[], organizationId?: string) {
    if (organizationId) {
      return organizationId === this.organizationId
        ? { id: organizationId }
        : null;
    }
    return recipients.includes(this.organizationAddress)
      ? { id: this.organizationId }
      : null;
  }

  async findThread(organizationId: string, messageIds: string[]) {
    const parent = [...this.storedEmails.values()].find(
      (email) =>
        email.organization_id === organizationId &&
        email.message_id !== null &&
        messageIds.includes(email.message_id),
    );
    return parent
      ? { customerId: parent.customer_id, orderId: parent.order_id }
      : null;
  }

  async findCustomer(_organizationId: string, senderAddress: string) {
    return senderAddress === "known@example.test" ? "customer-local" : null;
  }

  async insertEmail(record: InboundEmailRecord) {
    const key = `${record.organization_id}:${record.provider}:${record.provider_message_id}`;
    const existing = this.storedEmails.get(key);
    if (existing) return { id: existing.id, duplicate: true };

    const id = `email-${this.storedEmails.size + 1}`;
    this.storedEmails.set(key, { ...record, id });
    this.emailStatuses.set(id, "received");
    return { id, duplicate: false };
  }

  async getAttachmentIds(emailId: string) {
    return new Set(
      this.attachments
        .filter((attachment) => attachment.email_id === emailId)
        .map((attachment) => attachment.provider_attachment_id),
    );
  }

  async uploadAttachment(_bucket: string, path: string) {
    this.uploadedFiles.push(path);
  }

  async saveAttachment(record: AttachmentRecord) {
    this.attachments.push(record);
  }

  async finalizeEmail(
    emailId: string,
    status: "received" | "needs_review",
  ) {
    this.emailStatuses.set(emailId, status);
  }

  async markEmailFailed() {}
}

function createPayload(overrides: Record<string, unknown> = {}) {
  return {
    providerMessageId: "mock-message-1",
    messageId: "<first@velto.local>",
    from: "known@example.test",
    to: ["firma@velto.local"],
    subject: "Defekte Beleuchtung",
    text: "Bitte die Beleuchtung prüfen.",
    receivedAt: "2026-12-04T18:00:00.000Z",
    attachments: [
      {
        providerAttachmentId: "file-1",
        filename: "notiz.txt",
        mimeType: "text/plain",
        byteSize: 5,
        contentBase64: Buffer.from("Hallo", "utf8").toString("base64"),
      },
    ],
    ...overrides,
  };
}

test("mock inbound routes by organization address and deduplicates messages and attachments", async () => {
  const store = new MemoryInboundStore();
  const provider = new MockInboundProvider();
  const parsed = provider.parsePayload(createPayload());

  const first = await processInboundEmail(store, provider.id, parsed);
  const retry = await processInboundEmail(store, provider.id, parsed);

  assert.equal(first.organizationId, "org-local");
  assert.equal(first.duplicate, false);
  assert.equal(retry.duplicate, true);
  assert.equal(store.storedEmails.size, 1);
  assert.equal(store.attachments.length, 1);
  assert.equal(store.uploadedFiles.length, 1);
  assert.equal(store.attachments[0].scan_status, "pending");
});

test("mock inbound matches reply headers only within the organization", async () => {
  const store = new MemoryInboundStore();
  const provider = new MockInboundProvider();
  const firstEmail = await processInboundEmail(
    store,
    provider.id,
    provider.parsePayload(createPayload({ attachments: [] })),
  );
  const firstRecord = [...store.storedEmails.values()][0];
  firstRecord.order_id = "order-local";

  const reply = await processInboundEmail(
    store,
    provider.id,
    provider.parsePayload(
      createPayload({
        providerMessageId: "mock-message-2",
        messageId: "<reply@velto.local>",
        inReplyTo: "<first@velto.local>",
        references: ["<first@velto.local>"],
        attachments: [],
      }),
    ),
  );

  assert.equal(firstEmail.organizationId, "org-local");
  assert.equal(reply.threadMatched, true);
  const replyRecord = [...store.storedEmails.values()].find(
    (record) => record.id === reply.emailId,
  );
  assert.equal(replyRecord?.classification, "reply");
  assert.equal(replyRecord?.order_id, "order-local");
});

test("mock inbound rejects a recipient not routed to the user's organization", async () => {
  const store = new MemoryInboundStore();
  const provider = new MockInboundProvider();
  await assert.rejects(
    processInboundEmail(
      store,
      provider.id,
      provider.parsePayload(
        createPayload({ to: ["other-company@velto.local"], attachments: [] }),
      ),
    ),
    { httpStatus: 404 },
  );
});

test("mailbox ingestion uses the authenticated organization, not recipient routing", async () => {
  const store = new MemoryInboundStore();
  const provider = new MockInboundProvider();
  const result = await processInboundEmail(
    store,
    "microsoft_graph",
    provider.parsePayload(
      createPayload({
        to: ["mailbox-alias@example.test"],
        attachments: [],
      }),
    ),
    store.organizationId,
  );

  assert.equal(result.organizationId, store.organizationId);
  assert.equal(
    [...store.storedEmails.values()][0].organization_id,
    store.organizationId,
  );
});

test("mock inbound quarantines attachments with unsupported content", async () => {
  const store = new MemoryInboundStore();
  const provider = new MockInboundProvider();
  const result = await processInboundEmail(
    store,
    provider.id,
    provider.parsePayload(
      createPayload({
        attachments: [
          {
            providerAttachmentId: "script-1",
            filename: "script.exe",
            mimeType: "application/octet-stream",
            byteSize: 5,
            contentBase64: Buffer.from("hello", "utf8").toString("base64"),
          },
        ],
      }),
    ),
  );

  assert.equal(result.quarantinedAttachmentCount, 1);
  assert.equal(store.uploadedFiles.length, 0);
  assert.equal(store.attachments[0].scan_status, "quarantined");
  assert.equal(store.emailStatuses.get(result.emailId), "needs_review");
});

test("ambiguous thread references are not automatically assigned", async () => {
  const client = createClient("https://supabase.test", "synthetic-key", {
    auth: { persistSession: false },
    global: { fetch: async (input) => {
      const url = new URL(String(input));
      assert.equal(url.searchParams.get("organization_id"), "eq.org-a");
      assert.equal(url.searchParams.get("limit"), "2");
      return Response.json([
        { customer_id: "customer-a", order_id: "order-a" },
        { customer_id: "customer-b", order_id: "order-b" },
      ]);
    } },
  });
  const store = createSupabaseInboundEmailStore(client);
  assert.equal(await store.findThread("org-a", ["<a@example.test>", "<b@example.test>"]), null);
});

test("retry finalization cannot reset processed or ignored email status", async () => {
  const client = createClient("https://supabase.test", "synthetic-key", {
    auth: { persistSession: false },
    global: { fetch: async (input, init) => {
      const url = new URL(String(input));
      assert.equal(init?.method, "PATCH");
      assert.equal(url.searchParams.get("id"), "eq.email-a");
      assert.equal(url.searchParams.get("processing_status"), "in.(received,failed)");
      return new Response(null, { status: 204 });
    } },
  });
  await createSupabaseInboundEmailStore(client).finalizeEmail("email-a", "received", null);
});
