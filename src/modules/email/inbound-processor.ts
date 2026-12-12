import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InboundEmail } from "./contract.ts";

const maxTotalAttachmentBytes = 20 * 1024 * 1024;
const allowedMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export class InboundProcessingError extends Error {
  readonly httpStatus: number;

  constructor(
    message: string,
    httpStatus = 503,
  ) {
    super(message);
    this.name = "InboundProcessingError";
    this.httpStatus = httpStatus;
  }
}

export interface PreparedAttachment {
  id: string;
  filename: string;
  mimeType: string;
  content: Buffer;
  byteSize: number;
  checksum: string;
  quarantined: boolean;
}

export interface InboundEmailRecord {
  organization_id: string;
  mailbox_id?: string;
  provider: string;
  provider_message_id: string;
  message_id: string | null;
  in_reply_to: string | null;
  references_ids: string[];
  from_address: string;
  to_addresses: string[];
  cc_addresses: string[];
  subject: string;
  text_body: string | null;
  html_body: string | null;
  received_at: string;
  processing_status: "received";
  classification: "reply" | null;
  customer_id: string | null;
  order_id: string | null;
}

export interface AttachmentRecord {
  organization_id: string;
  email_id: string;
  provider_attachment_id: string;
  filename: string;
  mime_type: string;
  byte_size: number;
  storage_bucket: string;
  storage_path: string;
  checksum: string;
  scan_status: "pending" | "quarantined";
}

export interface InboundEmailStore {
  resolveOrganization(
    recipients: string[],
    organizationId?: string,
  ): Promise<{ id: string } | null>;
  findThread(
    organizationId: string,
    messageIds: string[],
  ): Promise<{ customerId: string | null; orderId: string | null } | null>;
  findCustomer(
    organizationId: string,
    senderAddress: string,
  ): Promise<string | null>;
  insertEmail(
    record: InboundEmailRecord,
  ): Promise<{ id: string; duplicate: boolean }>;
  getAttachmentIds(emailId: string): Promise<Set<string>>;
  uploadAttachment(
    bucket: string,
    path: string,
    content: Buffer,
    mimeType: string,
  ): Promise<void>;
  saveAttachment(record: AttachmentRecord): Promise<void>;
  finalizeEmail(
    emailId: string,
    status: "received" | "needs_review",
    error: string | null,
  ): Promise<void>;
  markEmailFailed(emailId: string, error: string): Promise<void>;
}

function decodeBase64(value: string) {
  const compact = value.replace(/\s/g, "");
  if (
    compact.length % 4 === 1 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(compact)
  ) {
    return null;
  }

  const decoded = Buffer.from(compact, "base64");
  return decoded.toString("base64").replace(/=+$/, "") ===
    compact.replace(/=+$/, "")
    ? decoded
    : null;
}

function isAllowedContent(mimeType: string, content: Buffer) {
  switch (mimeType) {
    case "application/pdf":
      return content.subarray(0, 5).toString("ascii") === "%PDF-";
    case "image/jpeg":
      return (
        content.length >= 3 &&
        content[0] === 0xff &&
        content[1] === 0xd8 &&
        content[2] === 0xff
      );
    case "image/png":
      return content
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    case "image/webp":
      return (
        content.length >= 12 &&
        content.subarray(0, 4).toString("ascii") === "RIFF" &&
        content.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case "text/plain":
      try {
        new TextDecoder("utf-8", { fatal: true }).decode(content);
        return !content.some(
          (byte) =>
            (byte < 32 && ![9, 10, 12, 13].includes(byte)) || byte === 127,
        );
      } catch {
        return false;
      }
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return (
        content.length >= 4 &&
        content[0] === 0x50 &&
        content[1] === 0x4b &&
        content[2] === 0x03 &&
        content[3] === 0x04
      );
    default:
      return false;
  }
}

function safeFilename(filename: string) {
  const safe = filename
    .normalize("NFKC")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 120);
  return safe || "attachment";
}

function prepareAttachments(email: InboundEmail): PreparedAttachment[] {
  let totalBytes = 0;
  return email.attachments.map((attachment, index) => {
    const content = decodeBase64(attachment.contentBase64);
    if (!content || content.byteLength !== attachment.byteSize) {
      throw new InboundProcessingError(
        `Invalid attachment content at index ${index}.`,
        400,
      );
    }

    totalBytes += content.byteLength;
    if (totalBytes > maxTotalAttachmentBytes) {
      throw new InboundProcessingError(
        "Combined attachment size exceeds the allowed limit.",
        413,
      );
    }

    const mimeType = attachment.mimeType.split(";")[0].trim().toLowerCase();
    return {
      id: attachment.providerAttachmentId ?? `${email.providerMessageId}-${index}`,
      filename: safeFilename(attachment.filename),
      mimeType,
      content,
      byteSize: content.byteLength,
      checksum: createHash("sha256").update(content).digest("hex"),
      quarantined:
        !allowedMimeTypes.has(mimeType) || !isAllowedContent(mimeType, content),
    };
  });
}

export async function processInboundEmail(
  store: InboundEmailStore,
  providerId: string,
  email: InboundEmail,
  organizationId?: string,
  mailboxId?: string,
) {
  const preparedAttachments = prepareAttachments(email);
  const recipients = [...new Set(email.to.map((address) => address.toLowerCase()))];
  const organization = await store.resolveOrganization(recipients, organizationId);

  if (!organization) {
    throw new InboundProcessingError(
      "Inbound recipient is not configured for an accessible organization.",
      404,
    );
  }

  const references = [
    email.inReplyTo,
    ...email.references,
  ].filter((reference): reference is string => Boolean(reference));
  const parentEmail = references.length
    ? await store.findThread(organization.id, references)
    : null;
  const customerId =
    parentEmail?.customerId ??
    (await store.findCustomer(organization.id, email.from));

  const { id: emailId, duplicate } = await store.insertEmail({
    organization_id: organization.id,
    ...(mailboxId ? { mailbox_id: mailboxId } : {}),
    provider: providerId,
    provider_message_id: email.providerMessageId,
    message_id: email.messageId ?? null,
    in_reply_to: email.inReplyTo ?? null,
    references_ids: email.references,
    from_address: email.from,
    to_addresses: email.to,
    cc_addresses: email.cc,
    subject: email.subject,
    text_body: email.text ?? null,
    html_body: email.html ?? null,
    received_at: email.receivedAt,
    processing_status: "received",
    classification: parentEmail ? "reply" : null,
    customer_id: customerId,
    order_id: parentEmail?.orderId ?? null,
  });

  const savedIds = await store.getAttachmentIds(emailId);
  let needsReview = false;
  const storageBucket = "velto-email-attachments";

  for (const [index, attachment] of preparedAttachments.entries()) {
    if (savedIds.has(attachment.id)) {
      needsReview ||= attachment.quarantined;
      continue;
    }

    const attachmentIdHash = createHash("sha256")
      .update(attachment.id)
      .digest("hex")
      .slice(0, 16);
    const storagePath = `${organization.id}/${emailId}/${attachmentIdHash}-${attachment.checksum.slice(0, 16)}-${attachment.filename}`;
    if (!attachment.quarantined) {
      try {
        await store.uploadAttachment(
          storageBucket,
          storagePath,
          attachment.content,
          attachment.mimeType,
        );
      } catch {
        await store.markEmailFailed(emailId, "Attachment storage failed.");
        throw new InboundProcessingError(
          `Could not store attachment ${index + 1}.`,
        );
      }
    } else {
      needsReview = true;
    }

    try {
      await store.saveAttachment({
        organization_id: organization.id,
        email_id: emailId,
        provider_attachment_id: attachment.id,
        filename: attachment.filename,
        mime_type: attachment.mimeType,
        byte_size: attachment.byteSize,
        storage_bucket: storageBucket,
        storage_path: attachment.quarantined
          ? `${organization.id}/${emailId}/quarantine/${attachmentIdHash}-${attachment.filename}`
          : storagePath,
        checksum: attachment.checksum,
        scan_status: attachment.quarantined ? "quarantined" : "pending",
      });
    } catch {
      await store.markEmailFailed(
        emailId,
        "Attachment metadata could not be stored.",
      );
      throw new InboundProcessingError(
        `Could not store attachment metadata for attachment ${index + 1}.`,
      );
    }
  }

  await store.finalizeEmail(
    emailId,
    needsReview ? "needs_review" : "received",
    needsReview ? "One or more attachments were quarantined." : null,
  );

  return {
    organizationId: organization.id,
    emailId,
    duplicate,
    attachmentCount: preparedAttachments.length,
    quarantinedAttachmentCount: preparedAttachments.filter(
      (attachment) => attachment.quarantined,
    ).length,
    threadMatched: Boolean(parentEmail),
  };
}

export function createSupabaseInboundEmailStore(
  client: SupabaseClient,
): InboundEmailStore {
  return {
    async resolveOrganization(recipients, organizationId) {
      if (organizationId) {
        const { data, error } = await client
          .from("organizations")
          .select("id")
          .eq("id", organizationId)
          .maybeSingle();
        if (error) {
          throw new InboundProcessingError(
            `Could not resolve mailbox organization (${error.code}).`,
          );
        }
        return data ? { id: data.id } : null;
      }

      const { data, error } = await client
        .from("organizations")
        .select("id")
        .in("inbound_email_address", recipients);
      if (error) {
        throw new InboundProcessingError(
          `Could not resolve inbound recipient (${error.code}).`,
        );
      }
      if (data.length !== 1) return null;
      return { id: data[0].id };
    },
    async findThread(organizationId, messageIds) {
      const { data, error } = await client
        .from("emails")
        .select("customer_id,order_id")
        .eq("organization_id", organizationId)
        .in("message_id", messageIds)
        .limit(2);
      if (error) {
        throw new InboundProcessingError(
          `Could not match email thread (${error.code}).`,
        );
      }
      return data.length === 1
        ? { customerId: data[0].customer_id, orderId: data[0].order_id }
        : null;
    },
    async findCustomer(organizationId, senderAddress) {
      const safeSender = senderAddress.replace(/[\\%_]/g, "\\$&");
      const { data, error } = await client
        .from("customers")
        .select("id")
        .eq("organization_id", organizationId)
        .ilike("email", safeSender)
        .eq("is_archived", false)
        .limit(2);
      if (error) {
        throw new InboundProcessingError(
          `Could not match email sender (${error.code}).`,
        );
      }
      return data.length === 1 ? data[0].id : null;
    },
    async insertEmail(record) {
      if (record.mailbox_id) {
        const { data: legacy, error: legacyError } = await client
          .from("emails")
          .select("id,message_id,from_address")
          .eq("organization_id", record.organization_id)
          .eq("provider", record.provider)
          .eq("provider_message_id", record.provider_message_id)
          .is("mailbox_id", null)
          .maybeSingle();
        if (legacyError) {
          throw new InboundProcessingError(`Could not check legacy inbound message (${legacyError.code}).`);
        }
        if (legacy) {
          if (!record.message_id || record.message_id !== legacy.message_id ||
              record.from_address.toLowerCase() !== legacy.from_address.toLowerCase()) {
            throw new InboundProcessingError("Existing mailbox message cannot be assigned safely.", 409);
          }
          return { id: legacy.id, duplicate: true };
        }
      }
      const { data, error } = await client
        .from("emails")
        .insert(record)
        .select("id")
        .single();

      if (error?.code === "23505") {
        let query = client
          .from("emails")
          .select("id")
          .eq("organization_id", record.organization_id)
          .eq("provider", record.provider)
          .eq("provider_message_id", record.provider_message_id);
        if (record.mailbox_id) query = query.eq("mailbox_id", record.mailbox_id);
        const { data: existing, error: lookupError } = await query.maybeSingle();
        if (lookupError || !existing) {
          throw new InboundProcessingError(
            `Could not resolve duplicate inbound message (${lookupError?.code ?? error.code}).`,
          );
        }
        return { id: existing.id, duplicate: true };
      }

      if (error || !data) {
        throw new InboundProcessingError(
          `Could not store inbound email (${error?.code ?? "unknown"}).`,
        );
      }
      return { id: data.id, duplicate: false };
    },
    async getAttachmentIds(emailId) {
      const { data, error } = await client
        .from("email_attachments")
        .select("provider_attachment_id")
        .eq("email_id", emailId);
      if (error) {
        throw new InboundProcessingError(
          `Could not check stored attachments (${error.code}).`,
        );
      }
      return new Set(
        data
          .map((attachment) => attachment.provider_attachment_id)
          .filter((id): id is string => Boolean(id)),
      );
    },
    async uploadAttachment(bucket, path, content, mimeType) {
      const { error } = await client.storage.from(bucket).upload(path, content, {
        contentType: mimeType,
        upsert: true,
      });
      if (error) {
        throw new InboundProcessingError(
          `Could not upload attachment (${error.message}).`,
        );
      }
    },
    async saveAttachment(record) {
      const { error } = await client
        .from("email_attachments")
        .upsert(record, {
          onConflict: "email_id,provider_attachment_id",
          ignoreDuplicates: true,
        });
      if (error) {
        throw new InboundProcessingError(
          `Could not save attachment metadata (${error.code}).`,
        );
      }
    },
    async finalizeEmail(emailId, status, processingError) {
      const { error } = await client
        .from("emails")
        .update({
          processing_status: status,
          processing_error: processingError,
        })
        .eq("id", emailId)
        .in("processing_status", ["received", "failed"]);
      if (error) {
        throw new InboundProcessingError(
          `Could not finalize inbound email (${error.code}).`,
        );
      }
    },
    async markEmailFailed(emailId, processingError) {
      const { error } = await client
        .from("emails")
        .update({
          processing_status: "failed",
          processing_error: processingError,
        })
        .eq("id", emailId);
      if (error) {
        console.error("Could not mark inbound email as failed", {
          code: error.code,
        });
      }
    },
  };
}
