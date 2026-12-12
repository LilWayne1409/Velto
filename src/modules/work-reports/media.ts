export const MAX_REPORT_MEDIA_BYTES = 15 * 1024 * 1024;
export const REPORT_MEDIA_BUCKET = "velto-work-report-media";

export function detectReportMedia(bytes: Uint8Array, kind: string): string | null {
  const starts = (...signature: number[]) => signature.every((value, index) => bytes[index] === value);
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  if (kind === "photo") {
    if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
    if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
    if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
    if (ascii(4, 8) === "ftyp" && ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(ascii(8, 12))) return "image/heic";
  }
  if (kind === "audio") {
    if (starts(0x1a, 0x45, 0xdf, 0xa3)) return "audio/webm";
    if (ascii(0, 4) === "OggS") return "audio/ogg";
    if (ascii(4, 8) === "ftyp" && ["M4A ", "mp42", "isom", "mp41"].includes(ascii(8, 12))) return "audio/mp4";
  }
  return null;
}

export function safeMediaFilename(name: string) {
  return Array.from(name.replace(/[\u0000-\u001f\u007f/\\]/g, "_")).slice(0, 160).join("") || "aufnahme";
}

export function mayModifyReportMedia(role: string, userId: string, employeeId: string, status: string) {
  return role === "owner" || role === "admin" ||
    (role === "employee" && userId === employeeId && (status === "draft" || status === "submitted"));
}
