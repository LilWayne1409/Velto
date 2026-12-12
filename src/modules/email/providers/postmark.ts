import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  inboundEmailSchema,
  type InboundEmailProvider,
} from "../contract.ts";

const addressSchema = z.object({
  Email: z.string().email().max(320),
});

const postmarkPayloadSchema = z.object({
  From: z.string().email().max(320),
  FromFull: addressSchema.optional(),
  ToFull: z.array(addressSchema).default([]),
  CcFull: z.array(addressSchema).default([]),
  OriginalRecipient: z.string().email().max(320).optional(),
  MessageID: z.string().trim().min(1).max(500),
  Date: z.string().min(1).max(100),
  Subject: z.string().max(998).optional().nullable(),
  TextBody: z.string().max(500_000).optional().nullable(),
  HtmlBody: z.string().max(1_000_000).optional().nullable(),
  Headers: z
    .array(
      z.object({
        Name: z.string().max(998),
        Value: z.string().max(10_000),
      }),
    )
    .max(200)
    .default([]),
  Attachments: z
    .array(
      z.object({
        Name: z.string().trim().min(1).max(255),
        Content: z.string().max(28_000_000),
        ContentType: z.string().trim().min(1).max(255),
        ContentLength: z.number().int().nonnegative().max(20 * 1024 * 1024),
      }),
    )
    .max(20)
    .default([]),
});

function constantTimeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function headerValue(
  headers: Array<{ Name: string; Value: string }>,
  name: string,
) {
  return headers.find((header) => header.Name.toLowerCase() === name.toLowerCase())
    ?.Value;
}

export class PostmarkInboundProvider
  implements InboundEmailProvider<unknown>
{
  readonly id = "postmark";

  async verifyRequest(request: Request, _rawBody: string) {
    void _rawBody;
    const expectedUsername = process.env.POSTMARK_INBOUND_USERNAME;
    const expectedPassword = process.env.POSTMARK_INBOUND_PASSWORD;
    const authorization = request.headers.get("authorization");

    if (!expectedUsername || !expectedPassword || !authorization) return false;

    const match = /^Basic\s+([A-Za-z0-9+/]+=*)$/i.exec(authorization);
    if (!match) return false;

    const decoded = Buffer.from(match[1], "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    if (separator < 0) return false;

    const username = decoded.slice(0, separator);
    const password = decoded.slice(separator + 1);
    return (
      constantTimeEqual(username, expectedUsername) &&
      constantTimeEqual(password, expectedPassword)
    );
  }

  parsePayload(payload: unknown) {
    const parsed = postmarkPayloadSchema.parse(payload);
    const receivedDate = new Date(parsed.Date);
    if (Number.isNaN(receivedDate.getTime())) {
      throw new Error("Postmark hat ein ungültiges Empfangsdatum geliefert.");
    }

    const recipients = parsed.ToFull.map(({ Email }) => Email.toLowerCase());
    if (recipients.length === 0 && parsed.OriginalRecipient) {
      recipients.push(parsed.OriginalRecipient.toLowerCase());
    }
    if (recipients.length === 0) {
      throw new Error("Postmark-E-Mail enthält keinen auflösbaren Empfänger.");
    }

    const messageId = headerValue(parsed.Headers, "Message-ID");
    const inReplyTo = headerValue(parsed.Headers, "In-Reply-To");
    const references = (headerValue(parsed.Headers, "References") ?? "")
      .split(/\s+/)
      .filter(Boolean);

    return inboundEmailSchema.parse({
      providerMessageId: parsed.MessageID,
      messageId,
      inReplyTo,
      references,
      from: (parsed.FromFull?.Email ?? parsed.From).toLowerCase(),
      to: recipients,
      cc: parsed.CcFull.map(({ Email }) => Email.toLowerCase()),
      subject: parsed.Subject?.trim() || "(Kein Betreff)",
      text: parsed.TextBody ?? undefined,
      html: parsed.HtmlBody ?? undefined,
      receivedAt: receivedDate.toISOString(),
      attachments: parsed.Attachments.map((attachment, index) => ({
        providerAttachmentId: `postmark-${index}`,
        filename: attachment.Name,
        mimeType: attachment.ContentType,
        byteSize: attachment.ContentLength,
        contentBase64: attachment.Content,
      })),
    });
  }
}
