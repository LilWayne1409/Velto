import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getApiManagerContext } from "@/lib/auth/api-manager";
import { DraftReviewError, draftReviewSchema, saveDraftReview } from "@/modules/ai/draft-review";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Ungültiger Anfrageursprung." }, { status: 403 });
  }
  const context = await getApiManagerContext();
  if ("response" in context) return context.response;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültiges JSON." }, { status: 400 });
  }
  const parsed = draftReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Bitte prüfe Titel, Beschreibung und die erkannten Angaben." }, { status: 400 });
  }
  try {
    const emailId = await saveDraftReview(context.supabase, context.organizationId, parsed.data);
    revalidatePath(`/inbox/${emailId}`);
    revalidatePath("/inbox");
    return NextResponse.json({ emailId }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DraftReviewError) {
      return NextResponse.json({ error: error.message }, { status: error.httpStatus, headers: { "Cache-Control": "no-store" } });
    }
    console.error("Unexpected email review error", { cause: "unexpected_review_error" });
    return NextResponse.json(
      { error: "Die Korrekturen konnten nicht gespeichert werden." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
