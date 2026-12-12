import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { downloadRecordDocument } from "@/modules/documents/document-download";
import { propertyDocumentsQuery } from "@/modules/properties/property-record";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ propertyId: string; documentId: string }> },
) {
  const { propertyId, documentId } = await params;
  const { supabase, organizationId, role } = await requireOrganization();

  return downloadRecordDocument(
    { role, organizationId, recordId: propertyId, documentId },
    {
      isUuid: (value) => z.string().uuid().safeParse(value).success,
      async lookup() {
        const { data: property, error: propertyError } = await supabase.from("properties")
          .select("id")
          .eq("organization_id", organizationId)
          .eq("id", propertyId)
          .maybeSingle();
        if (propertyError) {
          console.error("Could not verify property for document download", { code: propertyError.code });
          return { document: null, error: true };
        }
        if (!property) return { document: null, error: false };

        const { data, error } = await propertyDocumentsQuery(supabase, organizationId, propertyId)
          .eq("id", documentId).maybeSingle();
        if (error) {
          console.error("Could not verify property document", { code: error.code });
          return { document: null, error: true };
        }
        return { document: data, error: false };
      },
      async download(path) {
        const { data, error } = await supabase.storage.from("velto-documents").download(path);
        if (error) console.error("Could not download property document", { status: error.status });
        return { data, error: error ? (Number(error.status) === 404 ? "missing" : "unavailable") : null };
      },
    },
  );
}
