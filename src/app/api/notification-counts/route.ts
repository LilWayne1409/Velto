import { NextResponse } from "next/server";
import { requireOrganization } from "@/lib/auth";

export async function GET() {
  const { supabase, organizationId, user } = await requireOrganization();
  const countNotifications = (entityType?: "work_report") => {
    let query = supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("user_id", user.id)
      .is("read_at", null);
    if (entityType) query = query.eq("entity_type", entityType);
    return query;
  };
  const [all, email, order, workReport] = await Promise.all([
    countNotifications(),
    supabase
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .in("processing_status", ["received", "needs_review"]),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .eq("status", "new"),
    countNotifications("work_report"),
  ]);
  const errors = [all.error, email.error, order.error, workReport.error].filter(Boolean);
  if (errors.length || all.count === null || email.count === null || order.count === null || workReport.count === null) {
    console.error("Could not load notification counts", {
      codes: errors.map((error) => error?.code),
    });
    return NextResponse.json(
      { error: "Benachrichtigungszahlen konnten nicht geladen werden." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.json(
    { all: all.count, email: email.count, order: order.count, workReport: workReport.count },
    { headers: { "Cache-Control": "no-store" } },
  );
}
