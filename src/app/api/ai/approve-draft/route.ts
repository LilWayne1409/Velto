import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiManagerContext } from "@/lib/auth/api-manager";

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
    return NextResponse.json({ error: "Ungültige Entwurfs-ID." }, { status: 400 });
  }

  const { data: draft, error: draftUpdateError } = await context.supabase
    .from("order_drafts")
    .update({
      customer_id: parsed.data.customerId,
      property_id: parsed.data.propertyId,
    })
    .eq("id", parsed.data.draftId)
    .eq("organization_id", context.organizationId)
    .eq("status", "pending_review")
    .select("email_id")
    .maybeSingle();

  if (draftUpdateError) {
    console.error("Could not save AI draft assignment", {
      code: draftUpdateError.code,
    });
    return NextResponse.json(
      { error: "Kunden- oder Objektzuordnung konnte nicht gespeichert werden." },
      { status: 503 },
    );
  }
  if (!draft) {
    return NextResponse.json(
      { error: "Der Entwurf ist nicht mehr offen oder wurde nicht gefunden." },
      { status: 409 },
    );
  }

  const { data: orderId, error } = await context.supabase.rpc(
    "approve_order_draft",
    { draft_uuid: parsed.data.draftId },
  );

  if (error || !orderId) {
    console.error("Could not approve AI order draft", { code: error?.code });
    const status = error?.code === "P0001" ? 409 : error?.code === "42501" ? 403 : 503;
    return NextResponse.json(
      {
        error:
          error?.code === "P0001"
            ? error.message
            : error?.code === "42501"
              ? "Keine Berechtigung für diese Freigabe."
              : "Der Auftrag konnte nicht erstellt werden.",
      },
      { status },
    );
  }

  revalidatePath("/orders");
  revalidatePath(`/inbox/${draft.email_id}`);
  return NextResponse.json({ orderId });
}
