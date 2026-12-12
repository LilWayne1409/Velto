import { Buffer } from "node:buffer";
import { z } from "zod";
import { inboundEmailSchema, type InboundEmail } from "./contract.ts";

const emailAddressSchema = z.object({
  address: z.string().email(),
});

const recipientSchema = z.object({
  emailAddress: emailAddressSchema,
});

const profileSchema = z.object({
  id: z.string().min(1),
  mail: z.string().email().nullable().optional(),
  userPrincipalName: z.string().email(),
});

const graphMessageSchema = z.object({
  id: z.string().min(1),
  internetMessageId: z.string().nullable().optional(),
  from: recipientSchema,
  toRecipients: z.array(recipientSchema),
  ccRecipients: z.array(recipientSchema).default([]),
  subject: z.string().nullable().optional(),
  body: z
    .object({
      contentType: z.enum(["text", "html"]).optional(),
      content: z.string().optional(),
    })
    .nullable()
    .optional(),
  receivedDateTime: z.string().datetime({ offset: true }),
  hasAttachments: z.boolean().default(false),
  internetMessageHeaders: z
    .array(z.object({ name: z.string(), value: z.string() }))
    .default([]),
});

const graphMessageListSchema = z.object({
  value: z.array(z.union([
    z.object({ id: z.string().min(1), "@removed": z.object({ reason: z.string() }) }),
    graphMessageSchema,
  ])).max(10),
  "@odata.nextLink": z.string().optional(),
  "@odata.deltaLink": z.string().optional(),
});

const graphAttachmentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(255),
  contentType: z.string().optional(),
  size: z.number().int().nonnegative(),
  contentBytes: z.string().optional(),
  "@odata.type": z.string().optional(),
});

const graphAttachmentListSchema = z.object({
  value: z.array(graphAttachmentSchema).max(20),
  "@odata.nextLink": z.string().optional(),
});

export class MicrosoftGraphRequestError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Microsoft Graph request failed (${status}).`);
    this.name = "MicrosoftGraphRequestError";
    this.status = status;
  }
}

async function graphRequest(
  url: string,
  accessToken: string,
  fetcher: typeof fetch,
) {
  const response = await fetcher(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Prefer: 'IdType="ImmutableId"',
    },
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) {
    throw new MicrosoftGraphRequestError(response.status);
  }

  const maxResponseBytes = 30 * 1024 * 1024;
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > maxResponseBytes) {
    throw new Error("Microsoft Graph response exceeds the allowed size.");
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error("Microsoft Graph response body is empty.");
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxResponseBytes) {
      await reader.cancel();
      throw new Error("Microsoft Graph response exceeds the allowed size.");
    }
    chunks.push(value);
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

export async function getMicrosoftMailboxProfile(
  accessToken: string,
  fetcher: typeof fetch = fetch,
) {
  const profile = profileSchema.parse(
    await graphRequest(
      "https://graph.microsoft.com/v1.0/me?$select=id,mail,userPrincipalName",
      accessToken,
      fetcher,
    ),
  );
  return {
    id: profile.id,
    email: profile.mail ?? profile.userPrincipalName,
  };
}

export async function testMicrosoftMailboxReadAccess(
  accessToken: string,
  fetcher: typeof fetch = fetch,
) {
  const profile = await getMicrosoftMailboxProfile(accessToken, fetcher);
  const url = new URL("https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages");
  url.searchParams.set("$top", "1");
  url.searchParams.set("$select", "id");
  z.object({ value: z.array(z.object({ id: z.string().min(1) })).max(1) })
    .parse(await graphRequest(url.toString(), accessToken, fetcher));
  return profile;
}

export async function verifyMicrosoftReplySource(
  accessToken: string,
  messageId: string,
  expectedSender: string,
  expectedInternetMessageId: string | null,
  fetcher: typeof fetch = fetch,
) {
  const url = new URL(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}`);
  url.searchParams.set("$select", "id,internetMessageId,from,replyTo");
  const message = z.object({
    id: z.string(),
    internetMessageId: z.string().nullable().optional(),
    from: recipientSchema,
    replyTo: z.array(recipientSchema).default([]),
  }).parse(await graphRequest(url.toString(), accessToken, fetcher));
  const sender = expectedSender.trim().toLowerCase();
  if (
    message.id !== messageId ||
    message.from.emailAddress.address.toLowerCase() !== sender ||
    (expectedInternetMessageId && message.internetMessageId !== expectedInternetMessageId) ||
    message.replyTo.some((recipient) => recipient.emailAddress.address.toLowerCase() !== sender)
  ) {
    throw new Error("Die Microsoft-Nachricht oder Antwortadresse stimmt nicht mit der geprüften E-Mail überein.");
  }
}

export class MicrosoftReplySendError extends Error {
  readonly status: number | null;
  readonly confirmedFailure: boolean;

  constructor(status: number | null, confirmedFailure: boolean) {
    super("Microsoft reply request did not complete successfully.");
    this.name = "MicrosoftReplySendError";
    this.status = status;
    this.confirmedFailure = confirmedFailure;
  }
}

export async function sendMicrosoftReply(
  accessToken: string,
  messageId: string,
  body: string,
  fetcher: typeof fetch = fetch,
) {
  let response: Response;
  try {
    response = await fetcher(
      `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}/reply`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          Prefer: 'IdType="ImmutableId"',
        },
        body: JSON.stringify({ comment: body }),
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
        redirect: "error",
      },
    );
  } catch {
    throw new MicrosoftReplySendError(null, false);
  }
  if (response.status !== 202) {
    throw new MicrosoftReplySendError(
      response.status,
      [400, 401, 403, 404, 422].includes(response.status),
    );
  }
}

function messageHeader(
  headers: Array<{ name: string; value: string }>,
  name: string,
) {
  return headers.find((header) => header.name.toLowerCase() === name)?.value;
}

function messageReferences(value: string | undefined) {
  return value?.match(/<[^<>]+>/g) ?? [];
}

async function getMessageAttachments(
  messageId: string,
  accessToken: string,
  fetcher: typeof fetch,
) {
  const url = new URL(
    `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}/attachments`,
  );
  url.searchParams.set("$select", "id,name,contentType,size,contentBytes");
  const parsed = graphAttachmentListSchema.safeParse(
    await graphRequest(url.toString(), accessToken, fetcher),
  );
  if (!parsed.success) {
    throw new Error("Microsoft Graph returned an invalid attachment list.");
  }
  if (parsed.data["@odata.nextLink"]) {
    throw new Error("This mailbox message exceeds the attachment count limit.");
  }

  return parsed.data.value.map((attachment) => {
    if (
      attachment["@odata.type"] &&
      attachment["@odata.type"] !== "#microsoft.graph.fileAttachment"
    ) {
      throw new Error("This mailbox contains an unsupported attachment type.");
    }
    if (!attachment.contentBytes || attachment.size > 20 * 1024 * 1024) {
      throw new Error("A mailbox attachment is missing or exceeds 20 MB.");
    }

    return {
      providerAttachmentId: attachment.id,
      filename: attachment.name,
      mimeType: attachment.contentType ?? "application/octet-stream",
      byteSize: Buffer.from(attachment.contentBytes, "base64").byteLength,
      contentBase64: attachment.contentBytes,
    };
  });
}

function validatedDeltaUrl(value: string) {
  const url = new URL(value);
  if (
    url.origin !== "https://graph.microsoft.com" ||
    url.username || url.password || url.hash ||
    !/^\/v1\.0\/me\/mailfolders(?:\/[^/]+|\('[^/]*'\))\/messages\/delta$/i.test(url.pathname)
  ) {
    throw new Error("Microsoft Graph returned an invalid synchronization cursor.");
  }
  return url.toString();
}

export async function listMicrosoftInboxPage(
  accessToken: string,
  cursor: string | null,
  fetcher: typeof fetch = fetch,
): Promise<{ emails: InboundEmail[]; cursor: string; hasMore: boolean }> {
  let url: string;
  if (cursor) {
    url = validatedDeltaUrl(cursor);
  } else {
    const initialUrl = new URL("https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta");
    initialUrl.searchParams.set("$top", "10");
    initialUrl.searchParams.set(
      "$select",
      [
        "id",
        "internetMessageId",
        "from",
        "toRecipients",
        "ccRecipients",
        "subject",
        "body",
        "receivedDateTime",
        "hasAttachments",
        "internetMessageHeaders",
      ].join(","),
    );
    url = initialUrl.toString();
  }

  const response = graphMessageListSchema.safeParse(
    await graphRequest(url, accessToken, fetcher),
  );
  if (!response.success) {
    throw new Error("Microsoft Graph returned an invalid message list.");
  }
  const next = response.data["@odata.nextLink"];
  const delta = response.data["@odata.deltaLink"];
  if (Boolean(next) === Boolean(delta)) {
    throw new Error("Microsoft Graph returned an invalid synchronization cursor.");
  }
  const nextCursor = validatedDeltaUrl(next ?? delta ?? "");

  const emails: InboundEmail[] = [];
  let totalAttachmentBytes = 0;
  for (const message of response.data.value) {
    if ("@removed" in message) continue;
    const body = message.body;
    const headers = message.internetMessageHeaders;
    const inReplyTo = messageHeader(headers, "in-reply-to");
    const references = messageReferences(messageHeader(headers, "references"));
    const attachments = message.hasAttachments
      ? await getMessageAttachments(message.id, accessToken, fetcher)
      : [];
    totalAttachmentBytes += attachments.reduce(
      (total, attachment) => total + attachment.byteSize,
      0,
    );
    if (totalAttachmentBytes > 20 * 1024 * 1024) {
      throw new Error("Mailbox sync exceeds the combined 20 MB attachment limit.");
    }

    emails.push(
      inboundEmailSchema.parse({
        providerMessageId: message.id,
        messageId:
          message.internetMessageId ??
          messageHeader(headers, "message-id") ??
          undefined,
        inReplyTo,
        references,
        from: message.from.emailAddress.address,
        to: message.toRecipients.map(
          (recipient) => recipient.emailAddress.address,
        ),
        cc: message.ccRecipients.map(
          (recipient) => recipient.emailAddress.address,
        ),
        subject: message.subject ?? "(Kein Betreff)",
        text: body?.contentType === "text" ? body.content : undefined,
        html: body?.contentType === "html" ? body.content : undefined,
        receivedAt: message.receivedDateTime,
        attachments,
      }),
    );
  }
  return { emails, cursor: nextCursor, hasMore: Boolean(next) };
}
