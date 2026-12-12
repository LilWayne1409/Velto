import { Buffer } from "node:buffer";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { scheduleAutomaticEmailAnalysis } from "@/modules/ai/automatic-email-analysis";
import {
  createSupabaseInboundEmailStore,
  InboundProcessingError,
  processInboundEmail,
} from "@/modules/email/inbound-processor";
import { PostmarkInboundProvider } from "@/modules/email/providers/postmark";

export const runtime = "nodejs";

const maxBodyBytes = 30 * 1024 * 1024;

class PayloadTooLargeError extends Error {}

async function readBoundedBody(request: Request) {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > maxBodyBytes) throw new PayloadTooLargeError();

  const reader = request.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBodyBytes) {
      await reader.cancel();
      throw new PayloadTooLargeError();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function jsonResponse(body: object, status: number) {
  return NextResponse.json(body, { status });
}

export async function POST(request: Request) {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY ||
    !process.env.POSTMARK_INBOUND_USERNAME ||
    !process.env.POSTMARK_INBOUND_PASSWORD
  ) {
    return jsonResponse(
      { error: "Postmark inbound webhook is not configured." },
      503,
    );
  }

  let rawBody: string;
  try {
    rawBody = await readBoundedBody(request);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return jsonResponse({ error: "Webhook payload is too large." }, 413);
    }
    return jsonResponse({ error: "Could not read webhook payload." }, 400);
  }

  const provider = new PostmarkInboundProvider();
  if (!(await provider.verifyRequest(request, rawBody))) {
    return jsonResponse({ error: "Unauthorized webhook." }, 403);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "Invalid JSON payload." }, 403);
  }

  let email;
  try {
    email = provider.parsePayload(payload);
  } catch (error) {
    if (error instanceof ZodError || error instanceof Error) {
      return jsonResponse({ error: "Invalid Postmark inbound payload." }, 403);
    }
    return jsonResponse({ error: "Invalid Postmark inbound payload." }, 403);
  }

  try {
    const admin = createAdminClient();
    const result = await processInboundEmail(
      createSupabaseInboundEmailStore(admin),
      provider.id,
      email,
    );
    scheduleAutomaticEmailAnalysis(result.organizationId, result.emailId);
    return jsonResponse(
      {
        accepted: true,
        duplicate: result.duplicate,
      },
      200,
    );
  } catch (error) {
    if (error instanceof InboundProcessingError) {
      console.error("Postmark inbound processing failed", {
        status: error.httpStatus,
        error: error.message,
      });
      return jsonResponse(
        {
          error:
            error.httpStatus === 404
              ? "Inbound recipient is not configured."
              : "Could not process inbound email.",
        },
        error.httpStatus === 404 ? 403 : error.httpStatus,
      );
    }

    console.error("Postmark inbound processing failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return jsonResponse({ error: "Could not process inbound email." }, 503);
  }
}
