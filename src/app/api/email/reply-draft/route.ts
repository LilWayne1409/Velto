import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiManagerContext } from "@/lib/auth/api-manager";

export const runtime = "nodejs";

const requestSchema = z.object({
  emailId: z.string().uuid(),
  sourceAiRunId: z.string().uuid().nullable(),
  body: z.string().trim().min(1).max(5000),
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
    return jsonResponse({ error: "Ungültiger Antwortentwurf." }, 400);
  }

  const { supabase, organizationId, user } = context;
  const { data: email, error: emailError } = await supabase
    .from("emails")
    .select("id")
    .eq("id", parsed.data.emailId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (emailError) {
    console.error("Could not verify email for reply draft", {
      code: emailError.code,
    });
    return jsonResponse({ error: "E-Mail konnte nicht geprüft werden." }, 503);
  }
  if (!email) return jsonResponse({ error: "E-Mail nicht gefunden." }, 404);

  if (parsed.data.sourceAiRunId) {
    const { data: aiRun, error: aiRunError } = await supabase
      .from("ai_runs")
      .select("id")
      .eq("id", parsed.data.sourceAiRunId)
      .eq("email_id", email.id)
      .eq("organization_id", organizationId)
      .eq("status", "completed")
      .maybeSingle();

    if (aiRunError) {
      console.error("Could not verify source AI run for reply draft", {
        code: aiRunError.code,
      });
      return jsonResponse({ error: "Analyse konnte nicht geprüft werden." }, 503);
    }
    if (!aiRun) {
      return jsonResponse({ error: "Analyse gehört nicht zu dieser E-Mail." }, 400);
    }
  }

  const { data: existingDraft, error: existingDraftError } = await supabase
    .from("email_reply_drafts")
    .select("id,status")
    .eq("email_id", email.id)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (existingDraftError) {
    console.error("Could not load existing reply draft", {
      code: existingDraftError.code,
    });
    return jsonResponse({ error: "Antwortentwurf konnte nicht geladen werden." }, 503);
  }
  if (existingDraft?.status === "approved") {
    return jsonResponse(
      { error: "Der freigegebene Antwortentwurf ist gesperrt." },
      409,
    );
  }

  const draftQuery = existingDraft
    ? supabase
        .from("email_reply_drafts")
        .update({
          body: parsed.data.body,
          source_ai_run_id: parsed.data.sourceAiRunId,
        })
        .eq("id", existingDraft.id)
        .eq("organization_id", organizationId)
        .eq("status", "draft")
        .select("id,status,body")
        .single()
    : supabase
        .from("email_reply_drafts")
        .insert({
          organization_id: organizationId,
          email_id: email.id,
          source_ai_run_id: parsed.data.sourceAiRunId,
          body: parsed.data.body,
          created_by: user.id,
        })
        .select("id,status,body")
        .single();

  const { data: draft, error: draftError } = await draftQuery;
  if (draftError || !draft) {
    console.error("Could not save reply draft", { code: draftError?.code });
    return jsonResponse({ error: "Antwortentwurf konnte nicht gespeichert werden." }, 503);
  }

  revalidatePath(`/inbox/${email.id}`);
  return jsonResponse({
    replyDraftId: draft.id,
    replyDraftStatus: draft.status,
    replyDraft: draft.body,
    status: draft.status,
  });
}
