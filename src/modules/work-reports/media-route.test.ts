import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as mediaHelpers from "./media.ts";

const require = createRequire(import.meta.url);
const reportId = "ba000000-0000-4000-8000-000000000001";
const mediaId = "bb000000-0000-4000-8000-000000000001";
const organizationId = "bc000000-0000-4000-8000-000000000001";
const employeeId = "bd000000-0000-4000-8000-000000000001";
const orderId = "be000000-0000-4000-8000-000000000001";

function fixture(options: { reportVisible?: boolean; orderVisible?: boolean; status?: string } = {}) {
  let saved: Record<string, unknown> | null = null;
  let savedArgs: Record<string, unknown> | null = null;
  let uploads = 0;
  let uploadedBytes: number[] = [];
  let organizationChecks = 0;
  const supabase = {
    from(table: string) {
      return {
        select() { return this; },
        eq() { return this; },
        async maybeSingle() {
          if (table === "work_reports") return { data: options.reportVisible === false ? null : { id: reportId, order_id: orderId, employee_id: employeeId, status: options.status ?? "submitted" }, error: null };
          if (table === "work_report_media") return { data: saved, error: null };
          if (table === "orders") return { data: options.orderVisible === false ? null : { customer_id: "customer-a", property_id: "property-a" }, error: null };
          throw new Error(`Unexpected table: ${table}`);
        },
      };
    },
  };
  const admin = {
    storage: { from() { return {
      async upload(_path: string, bytes: Uint8Array) { uploads++; uploadedBytes = Array.from(bytes); return { error: null }; },
      async remove() { throw new Error("Unexpected cleanup"); },
    }; } },
    async rpc(name: string, args: Record<string, unknown>) {
      assert.equal(name, "save_work_report_media");
      savedArgs = args;
      saved = {
        id: args.p_id, uploaded_by: args.p_actor, kind: args.p_kind, filename: args.p_filename,
        mime_type: args.p_mime_type, byte_size: args.p_byte_size, sha256: args.p_sha256,
        customer_id: args.p_customer_id, property_id: args.p_property_id,
      };
      return { error: null };
    },
  };
  const js = ts.transpileModule(
    readFileSync(join(process.cwd(), "src", "app", "api", "work-reports", "[reportId]", "media", "route.ts"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } },
  ).outputText;
  const exports: { POST?: (request: Request, context: { params: Promise<{ reportId: string }> }) => Promise<Response> } = {};
  function mockedRequire(name: string) {
    if (name === "@/lib/auth") return { requireOrganization: async () => { organizationChecks++; return { supabase, organizationId, user: { id: employeeId }, role: "employee" }; } };
    if (name === "@/lib/supabase/admin") return { createAdminClient: () => admin };
    if (name === "@/modules/work-reports/media") return mediaHelpers;
    return require(name);
  }
  runInNewContext(js, { exports, require: mockedRequire, Request, Response, FormData, File, Uint8Array, URL, console });
  assert.ok(exports.POST);
  return { post: exports.POST, counts: () => ({ uploads, organizationChecks }), bytes: () => uploadedBytes, savedArgs: () => savedArgs };
}

function request(bytes: Uint8Array, origin = "https://velto.test", linkCustomer = false, linkProperty = false) {
  const form = new FormData();
  form.set("id", mediaId);
  form.set("kind", "photo");
  form.set("file", new File([Uint8Array.from(bytes)], "foto.jpg", { type: "image/jpeg" }));
  form.set("customer", String(linkCustomer));
  form.set("property", String(linkProperty));
  return new Request("https://velto.test/api/work-reports/report/media", {
    method: "POST", headers: { origin }, body: form,
  });
}
const context = { params: Promise.resolve({ reportId }) };

test("upload refuses cross-origin, invisible, and approved reports before storage access", async () => {
  const crossOrigin = fixture();
  assert.equal((await crossOrigin.post(request(new Uint8Array([0xff, 0xd8, 0xff]), "https://evil.test"), context)).status, 403);
  assert.deepEqual(crossOrigin.counts(), { uploads: 0, organizationChecks: 0 });
  const hidden = fixture({ reportVisible: false });
  assert.equal((await hidden.post(request(new Uint8Array([0xff, 0xd8, 0xff])), context)).status, 404);
  const approved = fixture({ status: "approved" });
  assert.equal((await approved.post(request(new Uint8Array([0xff, 0xd8, 0xff])), context)).status, 403);
  assert.equal(hidden.counts().uploads + approved.counts().uploads, 0);
});

test("photo associations use only the report's visible order", async () => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff]);
  const hidden = fixture({ orderVisible: false });
  assert.equal((await hidden.post(request(bytes, "https://velto.test", true, true), context)).status, 400);
  assert.equal(hidden.counts().uploads, 0);
  const visible = fixture();
  assert.equal((await visible.post(request(bytes, "https://velto.test", true, true), context)).status, 201);
  assert.equal(visible.savedArgs()?.p_customer_id, "customer-a");
  assert.equal(visible.savedArgs()?.p_property_id, "property-a");
});

test("upload rejects disguised files and repeats a successful request idempotently", async () => {
  const app = fixture();
  assert.equal((await app.post(request(new TextEncoder().encode("<svg>")), context)).status, 415);
  assert.equal(app.counts().uploads, 0);
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0x11]);
  assert.equal((await app.post(request(bytes), context)).status, 201);
  assert.deepEqual(app.bytes(), Array.from(bytes));
  assert.equal((await app.post(request(bytes), context)).status, 200);
  assert.equal(app.counts().uploads, 1);
});

test("upload rejects files over the size limit", async () => {
  const app = fixture();
  const bytes = new Uint8Array(mediaHelpers.MAX_REPORT_MEDIA_BYTES + 1);
  bytes.set([0xff, 0xd8, 0xff]);
  assert.equal((await app.post(request(bytes), context)).status, 400);
  assert.equal(app.counts().uploads, 0);
});

function downloadFixture(options: { reportVisible?: boolean; status?: string; path?: string } = {}) {
  const validPath = `${organizationId}/${reportId}/${mediaId}`;
  let downloads = 0;
  let removals = 0;
  let databaseDeletes = 0;
  const supabase = { from(table: string) { return {
    select() { return this; }, eq() { return this; },
    async maybeSingle() {
      if (table === "work_reports") return { data: options.reportVisible === false ? null : { id: reportId, employee_id: employeeId, status: options.status ?? "submitted" }, error: null };
      if (table === "work_report_media") return { data: { id: mediaId, storage_path: options.path ?? validPath, filename: "note.webm", mime_type: "audio/webm", kind: "audio" }, error: null };
      throw new Error(`Unexpected table: ${table}`);
    },
  }; } };
  const admin = {
    storage: { from() { return {
      async download() { downloads++; return { data: new Blob(["0123456789"]), error: null }; },
      async remove(paths: string[]) { assert.deepEqual(Array.from(paths), [validPath]); removals++; return { error: null }; },
    }; } },
    async rpc(name: string) { assert.equal(name, "remove_work_report_media"); databaseDeletes++; return { data: validPath, error: null }; },
  };
  const js = ts.transpileModule(
    readFileSync(join(process.cwd(), "src", "app", "api", "work-reports", "[reportId]", "media", "[mediaId]", "route.ts"), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } },
  ).outputText;
  type Handler = (request: Request, context: { params: Promise<{ reportId: string; mediaId: string }> }) => Promise<Response>;
  const exports: { GET?: Handler; DELETE?: Handler } = {};
  function mockedRequire(name: string) {
    if (name === "@/lib/auth") return { requireOrganization: async () => ({ supabase, organizationId, user: { id: employeeId }, role: "employee" }) };
    if (name === "@/lib/supabase/admin") return { createAdminClient: () => admin };
    if (name === "@/modules/work-reports/media") return mediaHelpers;
    return require(name);
  }
  runInNewContext(js, { exports, require: mockedRequire, Request, Response, URL, console });
  assert.ok(exports.GET);
  assert.ok(exports.DELETE);
  return { get: exports.GET, delete: exports.DELETE, counts: () => ({ downloads, removals, databaseDeletes }) };
}
const downloadContext = { params: Promise.resolve({ reportId, mediaId }) };

test("media reads enforce report visibility and storage path; audio supports private byte ranges", async () => {
  const hidden = downloadFixture({ reportVisible: false });
  assert.equal((await hidden.get(new Request("https://velto.test/media"), downloadContext)).status, 404);
  const otherTenant = downloadFixture({ path: `other/${reportId}/${mediaId}` });
  assert.equal((await otherTenant.get(new Request("https://velto.test/media"), downloadContext)).status, 404);
  assert.equal(hidden.counts().downloads + otherTenant.counts().downloads, 0);
  const valid = downloadFixture();
  const response = await valid.get(new Request("https://velto.test/media", { headers: { range: "bytes=2-5" } }), downloadContext);
  assert.equal(response.status, 206);
  assert.equal(await response.text(), "2345");
  assert.equal(response.headers.get("content-range"), "bytes 2-5/10");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});

test("media deletion requires permission and removes the authorized file", async () => {
  const approved = downloadFixture({ status: "approved" });
  const request = () => new Request("https://velto.test/media", { method: "DELETE", headers: { origin: "https://velto.test" } });
  assert.equal((await approved.delete(request(), downloadContext)).status, 403);
  assert.equal(approved.counts().databaseDeletes, 0);
  const valid = downloadFixture();
  assert.equal((await valid.delete(request(), downloadContext)).status, 204);
  assert.deepEqual(valid.counts(), { downloads: 0, removals: 1, databaseDeletes: 1 });
});
