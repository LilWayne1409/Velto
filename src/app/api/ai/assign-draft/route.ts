import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getApiManagerContext } from "@/lib/auth/api-manager";
import { DraftAssignmentError, saveDraftAssignment } from "@/modules/ai/draft-assignment";

export const runtime = "nodejs";

const requestSchema = z.object({
  draftId: z.string().uuid(),
  customerId: z.string().uuid().nullable(),
  propertyId: z.string().uuid().nullable(),
});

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

  const parsed = requestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Zuordnungsdaten." }, { status: 400 });
  }

  try {
    const result = await saveDraftAssignment(context.supabase, context.organizationId, parsed.data);
    revalidatePath(`/inbox/${result.emailId}`);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DraftAssignmentError) {
      return NextResponse.json({ error: error.message }, { status: error.httpStatus });
    }
    console.error("Unexpected AI draft assignment error", { cause: "unexpected_assignment_error" });
    return NextResponse.json({ error: "Die Zuordnung konnte nicht gespeichert werden." }, { status: 503 });
  }
}
