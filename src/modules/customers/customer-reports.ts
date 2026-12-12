import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export function customerReportsQuery(supabase: SupabaseClient, organizationId: string, customerId: string) {
  return supabase.from("work_reports")
    .select("id,report_date,status,order:orders!work_reports_organization_order_fkey!inner(order_number)")
    .eq("organization_id", organizationId)
    .eq("order.customer_id", customerId)
    .order("report_date", { ascending: false })
    .order("id", { ascending: false });
}
