import { z } from "zod";
import { createHash } from "node:crypto";
import { requireOrganization } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { detectReportMedia, MAX_REPORT_MEDIA_BYTES, mayModifyReportMedia, REPORT_MEDIA_BUCKET, safeMediaFilename } from "@/modules/work-reports/media";

const uuid = z.string().uuid();
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const failure = (status: number, error: string) => Response.json({ error }, { status, headers });

async function boundedForm(request: Request) {
  const max = MAX_REPORT_MEDIA_BYTES + 65536;
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > max)) throw new Error("size");
  if (!request.body) throw new Error("format");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new Error("size");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
  return new Request(request.url, { method: "POST", headers: { "content-type": request.headers.get("content-type") ?? "" }, body }).formData();
}

export async function POST(request: Request, { params }: { params: Promise<{ reportId: string }> }) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return failure(403, "Ungültiger Anfrageursprung.");
  const { reportId } = await params;
  if (!uuid.safeParse(reportId).success) return failure(400, "Ungültiger Bericht.");
  const { supabase, organizationId, user, role } = await requireOrganization();
  const { data: report, error: reportError } = await supabase.from("work_reports")
    .select("id,order_id,employee_id,status").eq("organization_id", organizationId).eq("id", reportId).maybeSingle();
  if (reportError) {
    console.error("Could not verify report for media upload", { code: reportError.code });
    return failure(503, "Der Bericht konnte nicht geprüft werden.");
  }
  if (!report) return failure(404, "Bericht nicht gefunden.");
  if (!mayModifyReportMedia(role, user.id, report.employee_id, report.status)) return failure(403, "Keine Berechtigung zum Hinzufügen.");

  let form: FormData;
  try { form = await boundedForm(request); }
  catch (error) {
    if (error instanceof Error && error.message === "size") return failure(413, "Die Datei ist größer als 15 MB.");
    console.error("Invalid report media upload body");
    return failure(400, "Die Datei konnte nicht gelesen werden.");
  }
  const file = form.get("file");
  const kind = form.get("kind");
  const id = form.get("id");
  if (!(file instanceof File) || typeof id !== "string" || !uuid.safeParse(id).success ||
      (kind !== "photo" && kind !== "audio") || file.size === 0 || file.size > MAX_REPORT_MEDIA_BYTES) {
    return failure(400, "Ungültige Datei oder Dateigröße.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectReportMedia(bytes, kind);
  if (!mimeType) return failure(415, "Dieser Dateityp wird nicht unterstützt.");
  const linkCustomer = form.get("customer") === "true";
  const linkProperty = form.get("property") === "true";
  if (kind !== "photo" && (linkCustomer || linkProperty)) return failure(400, "Sprachnotizen können nur dem Bericht zugeordnet werden.");
  let customerId: string | null = null;
  let propertyId: string | null = null;
  if (linkCustomer || linkProperty) {
    const { data: order, error } = await supabase.from("orders").select("customer_id,property_id")
      .eq("organization_id", organizationId).eq("id", report.order_id).maybeSingle();
    if (error) {
      console.error("Could not verify media associations", { code: error.code });
      return failure(503, "Zuordnungen konnten nicht geprüft werden.");
    }
    if (!order || (linkCustomer && !order.customer_id) || (linkProperty && !order.property_id)) {
      return failure(400, "Die gewünschte Zuordnung ist nicht verfügbar.");
    }
    customerId = linkCustomer ? order.customer_id : null;
    propertyId = linkProperty ? order.property_id : null;
  }

  const admin = createAdminClient();
  const path = `${organizationId}/${reportId}/${id}`;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const filename = safeMediaFilename(file.name);
  async function alreadySaved() {
    const { data, error } = await supabase.from("work_report_media")
      .select("id,uploaded_by,kind,filename,mime_type,byte_size,sha256,customer_id,property_id")
      .eq("organization_id", organizationId).eq("report_id", reportId).eq("id", id).maybeSingle();
    if (error) {
      console.error("Could not verify report media retry", { code: error.code });
      throw new Error("Die Datei konnte nicht überprüft werden.");
    }
    return data && data.uploaded_by === user.id && data.kind === kind && data.filename === filename &&
      data.mime_type === mimeType && data.byte_size === bytes.byteLength && data.sha256 === sha256 &&
      data.customer_id === customerId && data.property_id === propertyId;
  }
  if (await alreadySaved()) return Response.json({ id }, { status: 200, headers });
  const { error: uploadError } = await admin.storage.from(REPORT_MEDIA_BUCKET).upload(path, bytes, { contentType: mimeType, upsert: false });
  if (uploadError) {
    if (await alreadySaved()) return Response.json({ id }, { status: 200, headers });
    console.error("Could not upload report media", { status: uploadError.status });
    return failure(503, "Die Datei konnte nicht gespeichert werden. Prüfe den Bericht vor einem erneuten Versuch.");
  }
  const { error: insertError } = await admin.rpc("save_work_report_media", {
    p_id: id, p_organization_id: organizationId, p_report_id: reportId, p_actor: user.id,
    p_kind: kind, p_filename: filename, p_mime_type: mimeType, p_byte_size: bytes.byteLength,
    p_sha256: sha256, p_customer_id: customerId, p_property_id: propertyId,
  });
  if (insertError) {
    try {
      if (await alreadySaved()) return Response.json({ id }, { status: 200, headers });
    } catch {
      console.error("Could not confirm report media upload after database error", { code: insertError.code });
      return failure(503, "Der Uploadstatus ist unklar. Bitte prüfe den Bericht, bevor du es erneut versuchst.");
    }
    if (!/^(22|23|42|P0)/.test(insertError.code ?? "")) {
      console.error("Report media upload outcome uncertain; private object retained", { code: insertError.code, reportId, id });
      return failure(503, "Der Uploadstatus ist unklar. Bitte prüfe den Bericht, bevor du es erneut versuchst.");
    }
    const { error: cleanupError } = await admin.storage.from(REPORT_MEDIA_BUCKET).remove([path]);
    console.error("Could not save report media metadata", { code: insertError.code, cleanupFailed: Boolean(cleanupError), reportId, id });
    if (insertError.code === "23505" && !cleanupError) {
      return failure(409, "Diese Datei mit derselben Zuordnung ist bereits im Bericht vorhanden.");
    }
    return failure(503, "Die Dateizuordnung konnte nicht gespeichert werden.");
  }
  return Response.json({ id }, { status: 201, headers });
}
