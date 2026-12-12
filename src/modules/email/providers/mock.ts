import { z } from "zod";
import {
  inboundEmailSchema,
  type InboundEmailProvider,
} from "../contract.ts";

const mockPayloadSchema = z
  .object({
    providerMessageId: z.string().trim().min(1).max(500),
    messageId: z.string().trim().max(998).optional(),
    inReplyTo: z.string().trim().max(998).optional(),
    references: z.array(z.string().trim().max(998)).max(100).default([]),
    from: z.string().email().max(320),
    to: z.array(z.string().email().max(320)).min(1).max(50),
    cc: z.array(z.string().email().max(320)).max(50).default([]),
    subject: z.string().max(998).default("(Kein Betreff)"),
    text: z.string().max(500_000).optional(),
    html: z.string().max(1_000_000).optional(),
    receivedAt: z.string().datetime({ offset: true }).optional(),
    attachments: z
      .array(
        z.object({
          providerAttachmentId: z.string().trim().max(500).optional(),
          filename: z.string().trim().min(1).max(255),
          mimeType: z.string().trim().min(1).max(255),
          byteSize: z.number().int().nonnegative().max(20 * 1024 * 1024),
          contentBase64: z.string().max(28_000_000),
        }),
      )
      .max(20)
      .default([]),
  })
  .strict();

export class MockInboundProvider implements InboundEmailProvider<unknown> {
  readonly id = "mock";

  async verifyRequest(_request: Request, _rawBody: string) {
    void _request;
    void _rawBody;
    return process.env.NODE_ENV === "development";
  }

  parsePayload(payload: unknown) {
    const parsed = mockPayloadSchema.parse(payload);
    return inboundEmailSchema.parse({
      ...parsed,
      receivedAt: parsed.receivedAt ?? new Date().toISOString(),
    });
  }
}
