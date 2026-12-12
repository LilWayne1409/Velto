import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export function propertyReportsQuery(supabase: SupabaseClient, organizationId: string, propertyId: string) {
  return supabase.from("work_reports")
    .select("id,report_date,status,order:orders!work_reports_organization_order_fkey!inner(order_number)")
    .eq("organization_id", organizationId)
    .eq("order.property_id", propertyId)
    .order("report_date", { ascending: false })
    .order("id", { ascending: false });
}

export function propertyDocumentsQuery(supabase: SupabaseClient, organizationId: string, propertyId: string) {
  return supabase.from("documents")
    .select("id,filename,mime_type,created_at,storage_bucket,storage_path,order_match:orders!documents_organization_order_fkey()")
    .eq("organization_id", organizationId)
    .eq("order_match.property_id", propertyId)
    .or(`property_id.eq.${propertyId},order_match.not.is.null`);
}
