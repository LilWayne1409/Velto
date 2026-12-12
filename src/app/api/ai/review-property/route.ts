import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getApiManagerContext } from "@/lib/auth/api-manager";
import { PropertyReviewError, propertyFromReviewSchema, savePropertyFromReview } from "@/modules/ai/property-from-review";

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
  const parsed = propertyFromReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Bitte prüfe Kunde, Einsatzort und Adresse." }, { status: 400 });
  }
  try {
    const property = await savePropertyFromReview(context.supabase, context.organizationId, context.user.id, parsed.data);
    revalidatePath("/properties");
    return NextResponse.json({ property }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof PropertyReviewError) {
      return NextResponse.json({ error: error.message }, { status: error.httpStatus, headers: { "Cache-Control": "no-store" } });
    }
    console.error("Unexpected reviewed property error", { cause: "unexpected_property_error" });
    return NextResponse.json({ error: "Der Einsatzort konnte nicht gespeichert werden." }, { status: 503 });
  }
}
