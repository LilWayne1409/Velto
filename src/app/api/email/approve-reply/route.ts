import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getApiManagerContext } from "@/lib/auth/api-manager";
import { approveReviewedReply, ReplyApprovalError, replyApprovalSchema } from "@/modules/email/reply-approval";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json(
      { error: "Ungültiger Anfrageursprung." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const context = await getApiManagerContext();
  if ("response" in context) return context.response;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültiges JSON." }, { status: 400 });
  }

  const parsed = replyApprovalSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Angaben zur Antwortfreigabe." }, { status: 400 });
  }

  const { data: draft, error: draftError } = await context.supabase
    .from("email_reply_drafts")
    .select("email_id,status")
    .eq("id", parsed.data.replyDraftId)
    .eq("organization_id", context.organizationId)
    .maybeSingle();

  if (draftError) {
    console.error("Could not load reply draft for approval", {
      code: draftError.code,
    });
    return NextResponse.json(
      { error: "Antwortentwurf konnte nicht geladen werden." },
      { status: 503 },
    );
  }
  if (!draft) {
    return NextResponse.json({ error: "Antwortentwurf nicht gefunden." }, { status: 404 });
  }

  try {
    await approveReviewedReply(context.supabase, parsed.data);
  } catch (error) {
    if (error instanceof ReplyApprovalError) {
      return NextResponse.json({ error: error.message }, { status: error.httpStatus });
    }
    throw error;
  }

  revalidatePath(`/inbox/${draft.email_id}`);
  return NextResponse.json(
    { status: "approved", sent: false },
    { headers: { "Cache-Control": "no-store" } },
  );
}
