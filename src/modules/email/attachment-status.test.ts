import test from "node:test";
import assert from "node:assert/strict";
import { attachmentSecurityStatus } from "./attachment-status.ts";

test("attachment statuses distinguish clean, pending and unsafe files", () => {
  assert.equal(attachmentSecurityStatus("clean"), "Sicherheitsprüfung bestanden");
  assert.match(attachmentSecurityStatus("pending"), /Download gesperrt/);
  assert.match(attachmentSecurityStatus("quarantined"), /Quarantäne/);
  assert.match(attachmentSecurityStatus("failed"), /fehlgeschlagen.*gesperrt/);
  assert.match(attachmentSecurityStatus("unexpected"), /unbekannt.*gesperrt/);
});
