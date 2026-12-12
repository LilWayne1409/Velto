import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export function customerDocumentsQuery(
  supabase: SupabaseClient,
  organizationId: string,
  customerId: string,
) {
  return supabase.from("documents")
    .select("id,filename,mime_type,created_at,storage_bucket,storage_path,property_match:properties!documents_organization_property_fkey(),order_match:orders!documents_organization_order_fkey()")
    .eq("organization_id", organizationId)
    .eq("property_match.customer_id", customerId)
    .eq("order_match.customer_id", customerId)
    .or(`customer_id.eq.${customerId},property_match.not.is.null,order_match.not.is.null`);
}
