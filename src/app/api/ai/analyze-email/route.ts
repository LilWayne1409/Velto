import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiManagerContext } from "@/lib/auth/api-manager";
import {
  createAdminClient,
  SupabaseAdminConfigurationError,
} from "@/lib/supabase/admin";
import {
  EmailAnalysisWorkflowError,
  runEmailAnalysis,
} from "@/modules/ai/email-analysis-workflow";

export const runtime = "nodejs";

const requestSchema = z.object({
  emailId: z.string().uuid(),
  replaceRejectedDraft: z.boolean().optional().default(false),
});

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse({ error: "Ungültiger Anfrageursprung." }, 403);
  }

  const context = await getApiManagerContext();
  if ("response" in context) return context.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse({ error: "Ungültiges JSON." }, 400);
  }

  const parsed = requestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonResponse(
      { error: "E-Mail-ID oder Analyseanfrage ist ungültig." },
      400,
    );
  }

  try {
    const result = await runEmailAnalysis(createAdminClient(), {
      organizationId: context.organizationId,
      emailId: parsed.data.emailId,
      userId: context.user.id,
      trigger: "manual",
      replaceRejectedDraft: parsed.data.replaceRejectedDraft,
    });

    if (result.status !== "completed") {
      return jsonResponse(
        { error: "Die Analyse wurde nicht abgeschlossen." },
        409,
      );
    }

    return jsonResponse({
      aiRunId: result.aiRunId,
      replyDraft: result.replyDraft,
      draft: result.draft,
      entityResolution: {
        customerCreated: false,
        propertyCreated: false,
      },
    });
  } catch (error) {
    if (error instanceof SupabaseAdminConfigurationError) {
      console.error("Email analysis configuration failed", {
        errorClass: "SupabaseAdminConfigurationError",
        status: 503,
        cause: "service_role_key_missing",
      });
      return jsonResponse({ error: error.message }, 503);
    }
    if (error instanceof EmailAnalysisWorkflowError) {
      return jsonResponse({ error: error.message }, error.httpStatus);
    }

    console.error("Email analysis request failed", {
      errorClass: "UnexpectedError",
      status: 503,
      cause: "unexpected_analysis_error",
    });
    return jsonResponse(
      { error: "Die E-Mail-Analyse konnte nicht ausgeführt werden." },
      503,
    );
  }
}
