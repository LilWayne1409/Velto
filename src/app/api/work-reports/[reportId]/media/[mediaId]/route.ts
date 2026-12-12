import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { mayModifyReportMedia, REPORT_MEDIA_BUCKET } from "@/modules/work-reports/media";

const uuid = z.string().uuid();
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const failure = (status: number, error: string) => Response.json({ error }, { status, headers });

async function lookup(reportId: string, mediaId: string) {
  const { supabase, organizationId, user, role } = await requireOrganization();
  if (!uuid.safeParse(reportId).success || !uuid.safeParse(mediaId).success) return { error: failure(400, "Ungültige Dateizuordnung.") };
  const { data: report, error: reportError } = await supabase.from("work_reports").select("id,employee_id,status")
    .eq("organization_id", organizationId).eq("id", reportId).maybeSingle();
  if (reportError) {
    console.error("Could not verify report media access", { code: reportError.code });
    return { error: failure(503, "Der Bericht konnte nicht geprüft werden.") };
  }
  if (!report) return { error: failure(404, "Datei nicht gefunden.") };
  const { data: media, error: mediaError } = await supabase.from("work_report_media")
    .select("id,storage_path,mime_type,filename,kind").eq("organization_id", organizationId)
    .eq("report_id", reportId).eq("id", mediaId).maybeSingle();
  if (mediaError) {
    console.error("Could not verify report media metadata", { code: mediaError.code });
    return { error: failure(503, "Die Datei konnte nicht geprüft werden.") };
  }
  if (!media || media.storage_path !== `${organizationId}/${reportId}/${mediaId}`) return { error: failure(404, "Datei nicht gefunden.") };
  return { media, organizationId, actorId: user.id, canModify: mayModifyReportMedia(role, user.id, report.employee_id, report.status) };
}

export async function GET(request: Request, { params }: { params: Promise<{ reportId: string; mediaId: string }> }) {
  const { reportId, mediaId } = await params;
  const result = await lookup(reportId, mediaId);
  if (result.error) return result.error;
  const { data, error } = await createAdminClient().storage.from(REPORT_MEDIA_BUCKET).download(result.media.storage_path);
  if (error || !data) {
    console.error("Could not download report media", { status: error?.status });
    return failure(503, "Die Datei konnte nicht geladen werden.");
  }
  const inline = ["image/jpeg", "image/png", "image/webp", "audio/webm", "audio/ogg", "audio/mp4"].includes(result.media.mime_type);
  const filename = encodeURIComponent(result.media.filename).replace(/['()*]/g, (c: string) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const responseHeaders: Record<string, string> = {
    ...headers, "Content-Type": inline ? result.media.mime_type : "application/octet-stream",
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="datei"; filename*=UTF-8''${filename}`,
    "Content-Security-Policy": "sandbox", "Accept-Ranges": "bytes",
  };
  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${data.size}` } });
    const start = match[1] ? Number(match[1]) : Math.max(0, data.size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), data.size - 1) : data.size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= data.size || end < start) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${data.size}` } });
    responseHeaders["Content-Range"] = `bytes ${start}-${end}/${data.size}`;
    responseHeaders["Content-Length"] = String(end - start + 1);
    return new Response(data.slice(start, end + 1), { status: 206, headers: responseHeaders });
  }
  responseHeaders["Content-Length"] = String(data.size);
  return new Response(data, { headers: responseHeaders });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ reportId: string; mediaId: string }> }) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return failure(403, "Ungültiger Anfrageursprung.");
  const { reportId, mediaId } = await params;
  const result = await lookup(reportId, mediaId);
  if (result.error) return result.error;
  if (!result.canModify) return failure(403, "Keine Berechtigung zum Löschen.");
  const admin = createAdminClient();
  const { data: path, error: deleteError } = await admin.rpc("remove_work_report_media", {
    p_organization_id: result.organizationId, p_report_id: reportId, p_id: mediaId, p_actor: result.actorId,
  });
  if (deleteError) {
    console.error("Could not delete report media metadata", { code: deleteError.code });
    return failure(503, "Die Datei konnte nicht gelöscht werden.");
  }
  if (path !== result.media.storage_path) {
    console.error("Unexpected report media storage path after deletion");
    return failure(503, "Die Dateizuordnung wurde entfernt, der Speicher muss geprüft werden.");
  }
  const { error } = await admin.storage.from(REPORT_MEDIA_BUCKET).remove([path]);
  if (error) {
    console.error("Could not delete report media file", { status: error.status, reportId, mediaId });
    return failure(503, "Die Dateizuordnung wurde entfernt, die Speicherbereinigung muss geprüft werden.");
  }
  return new Response(null, { status: 204, headers });
}
