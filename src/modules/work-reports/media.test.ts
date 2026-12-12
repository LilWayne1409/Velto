import test from "node:test";
import assert from "node:assert/strict";
import { detectReportMedia, mayModifyReportMedia, safeMediaFilename } from "./media.ts";

test("media content is identified from signatures, not names or claimed MIME types", () => {
  assert.equal(detectReportMedia(new Uint8Array([0xff, 0xd8, 0xff, 0x00]), "photo"), "image/jpeg");
  assert.equal(detectReportMedia(new TextEncoder().encode("RIFFxxxxWEBP"), "photo"), "image/webp");
  assert.equal(detectReportMedia(new TextEncoder().encode("xxxxftypheic"), "photo"), "image/heic");
  assert.equal(detectReportMedia(new TextEncoder().encode("xxxxftypM4A "), "audio"), "audio/mp4");
  assert.equal(detectReportMedia(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]), "audio"), "audio/webm");
  assert.equal(detectReportMedia(new TextEncoder().encode("<svg onload="), "photo"), null);
  assert.equal(detectReportMedia(new TextEncoder().encode("xxxxftypM4A "), "photo"), null);
});

test("approved report media is modifiable only by managers", () => {
  assert.equal(mayModifyReportMedia("employee", "a", "a", "submitted"), true);
  assert.equal(mayModifyReportMedia("employee", "a", "a", "approved"), false);
  assert.equal(mayModifyReportMedia("employee", "b", "a", "submitted"), false);
  assert.equal(mayModifyReportMedia("admin", "b", "a", "approved"), true);
  assert.equal(safeMediaFilename("../file\n.jpg"), ".._file_.jpg");
});
