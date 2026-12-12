import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { customerDocumentsQuery } from "@/modules/customers/customer-documents";
import { downloadRecordDocument } from "@/modules/documents/document-download";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ customerId: string; documentId: string }> },
) {
  const { customerId, documentId } = await params;
  const { supabase, organizationId, role } = await requireOrganization();

  return downloadRecordDocument(
    { role, organizationId, recordId: customerId, documentId },
    {
      isUuid: (value) => z.string().uuid().safeParse(value).success,
      async lookup() {
        const { data: customer, error: customerError } = await supabase.from("customers")
          .select("id")
          .eq("organization_id", organizationId)
          .eq("id", customerId)
          .maybeSingle();
        if (customerError) {
          console.error("Could not verify customer for document download", { code: customerError.code });
          return { document: null, error: true };
        }
        if (!customer) return { document: null, error: false };

        const { data, error } = await customerDocumentsQuery(
          supabase, organizationId, customerId,
        ).eq("id", documentId).maybeSingle();
        if (error) {
          console.error("Could not verify customer document", { code: error.code });
          return { document: null, error: true };
        }
        return { document: data, error: false };
      },
      async download(path) {
        const { data, error } = await supabase.storage.from("velto-documents").download(path);
        if (error) console.error("Could not download customer document", { status: error.status });
        return { data, error: error ? (Number(error.status) === 404 ? "missing" : "unavailable") : null };
      },
    },
  );
}
