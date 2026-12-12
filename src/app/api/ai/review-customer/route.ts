import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getApiManagerContext } from "@/lib/auth/api-manager";
import { CustomerReviewError, customerFromReviewSchema, saveCustomerFromReview } from "@/modules/ai/customer-from-review";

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
  const parsed = customerFromReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Bitte prüfe Kundenname und Kontaktdaten." }, { status: 400 });
  }
  try {
    const customer = await saveCustomerFromReview(context.supabase, context.organizationId, context.user.id, parsed.data);
    revalidatePath("/customers");
    return NextResponse.json({ customer }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof CustomerReviewError) {
      return NextResponse.json({ error: error.message }, { status: error.httpStatus, headers: { "Cache-Control": "no-store" } });
    }
    console.error("Unexpected reviewed customer error", { cause: "unexpected_customer_error" });
    return NextResponse.json({ error: "Die Kundendaten konnten nicht gespeichert werden." }, { status: 503 });
  }
}
