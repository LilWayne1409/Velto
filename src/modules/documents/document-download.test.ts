import test from "node:test";
import assert from "node:assert/strict";
import { downloadRecordDocument, type DownloadDocument } from "./document-download.ts";

const context = { role: "admin", organizationId: "org", recordId: "customer", documentId: "document" };
const validDocument: DownloadDocument = { filename: "Rechnung.pdf", storage_bucket: "velto-documents", storage_path: "org/file.pdf" };

function setup(document: DownloadDocument | null = validDocument) {
  let lookups = 0;
  let downloads = 0;
  return {
    dependencies: {
      isUuid: (value: string) => value === "customer" || value === "document",
      lookup: async () => { lookups++; return { document, error: false }; },
      download: async () => { downloads++; return { data: new Blob(["private"]), error: null }; },
    },
    counts: () => ({ lookups, downloads }),
  };
}

test("authorized download is private, an attachment, and sanitizes its filename", async () => {
  const fixture = setup({ ...validDocument, filename: "a\r\n/ü.pdf" });
  const response = await downloadRecordDocument(context, fixture.dependencies);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "private");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("content-disposition") ?? "", /^attachment; filename="dokument"; filename\*=UTF-8''a___%C3%BC.pdf$/);
  assert.deepEqual(fixture.counts(), { lookups: 1, downloads: 1 });
});

test("invalid IDs, employee role, and unrelated or missing documents cannot download", async () => {
  for (const [ctx, document, status] of [
    [{ ...context, recordId: "invalid" }, validDocument, 400],
    [{ ...context, role: "employee" }, validDocument, 403],
    [context, null, 404],
  ] as const) {
    const fixture = setup(document);
    const response = await downloadRecordDocument(ctx, fixture.dependencies);
    assert.equal(response.status, status);
    assert.equal(fixture.counts().downloads, 0);
    if (status !== 404) assert.equal(fixture.counts().lookups, 0);
  }
});

test("long Unicode filenames do not split surrogate pairs", async () => {
  const fixture = setup({ ...validDocument, filename: `${"a".repeat(179)}😀.pdf` });
  const response = await downloadRecordDocument(context, fixture.dependencies);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition") ?? "", /%F0%9F%98%80$/);
});

test("other buckets, tenants, and unsafe storage paths are rejected", async () => {
  for (const document of [
    { ...validDocument, storage_bucket: "velto-email-attachments" },
    { ...validDocument, storage_path: "other/file.pdf" },
    { ...validDocument, storage_path: "org/../file.pdf" },
    { ...validDocument, storage_path: "org\\file.pdf" },
    { ...validDocument, storage_path: "org//file.pdf" },
  ]) {
    const fixture = setup(document);
    const response = await downloadRecordDocument(context, fixture.dependencies);
    assert.equal(response.status, 404);
    assert.equal(fixture.counts().downloads, 0);
  }
});

test("lookup and storage failures are explicit", async () => {
  const fixture = setup();
  const lookupFailure = await downloadRecordDocument(context, {
    ...fixture.dependencies, lookup: async () => ({ document: null, error: true }),
  });
  assert.equal(lookupFailure.status, 503);
  const missingFile = await downloadRecordDocument(context, {
    ...fixture.dependencies, download: async () => ({ data: null, error: "missing" }),
  });
  assert.equal(missingFile.status, 404);
  const storageFailure = await downloadRecordDocument(context, {
    ...fixture.dependencies, download: async () => ({ data: null, error: "unavailable" }),
  });
  assert.equal(storageFailure.status, 503);
});
