export type DownloadDocument = {
  filename: string;
  storage_bucket: string;
  storage_path: string;
};

type LookupResult = {
  document: DownloadDocument | null;
  error: boolean;
};

export async function downloadRecordDocument(
  context: {
    role: string;
    organizationId: string;
    recordId: string;
    documentId: string;
  },
  dependencies: {
    isUuid: (value: string) => boolean;
    lookup: () => Promise<LookupResult>;
    download: (path: string) => Promise<{ data: Blob | null; error: "missing" | "unavailable" | null }>;
  },
): Promise<Response> {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const failure = (status: number, message: string) =>
    Response.json({ error: message }, { status, headers });

  if (!dependencies.isUuid(context.recordId) || !dependencies.isUuid(context.documentId)) {
    return failure(400, "Ungültige Dokument- oder Zuordnungsnummer.");
  }
  if (context.role !== "owner" && context.role !== "admin") {
    return failure(403, "Du hast keine Berechtigung für diesen Download.");
  }
  const result = await dependencies.lookup();
  if (result.error) return failure(503, "Das Dokument konnte nicht geprüft werden.");
  if (!result.document) return failure(404, "Dokument nicht gefunden.");

  const { storage_bucket: bucket, storage_path: path, filename } = result.document;
  const segments = path.split("/");
  if (bucket !== "velto-documents" || segments[0] !== context.organizationId ||
      segments.length < 2 || segments.some((segment) => !segment || segment === "." || segment === ".." || /[\u0000-\u001f\u007f\\]/.test(segment))) {
    console.error("Document has an invalid storage location");
    return failure(404, "Dokument nicht verfügbar.");
  }

  const file = await dependencies.download(path);
  if (file.error === "unavailable") return failure(503, "Datei konnte nicht geladen werden.");
  if (file.error || !file.data) return failure(404, "Datei nicht verfügbar.");
  const safeName = Array.from(filename.replace(/[\u0000-\u001f\u007f/\\]/g, "_")).slice(0, 180).join("") || "dokument";
  const encodedName = encodeURIComponent(safeName).replace(/['()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return new Response(file.data, {
    headers: {
      ...headers,
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="dokument"; filename*=UTF-8''${encodedName}`,
      "Content-Security-Policy": "sandbox",
    },
  });
}
