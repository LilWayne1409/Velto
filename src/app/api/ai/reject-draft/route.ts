import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiManagerContext } from "@/lib/auth/api-manager";

export const runtime = "nodejs";

const requestSchema = z.object({
  draftId: z.string().uuid(),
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
    return NextResponse.json({ error: "Ungültige Entwurfs-ID." }, { status: 400 });
  }

  const { data, error } = await context.supabase
    .from("order_drafts")
    .update({
      status: "rejected",
      rejected_by: context.user.id,
      rejected_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.draftId)
    .eq("organization_id", context.organizationId)
    .eq("status", "pending_review")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Could not reject AI order draft", { code: error.code });
    return NextResponse.json(
      { error: "Entwurf konnte nicht abgelehnt werden." },
      { status: 503 },
    );
  }
  if (!data) {
    return NextResponse.json(
      { error: "Der Entwurf ist nicht mehr offen oder wurde nicht gefunden." },
      { status: 409 },
    );
  }

  return NextResponse.json({ status: "rejected" });
}
