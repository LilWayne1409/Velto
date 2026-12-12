import test from "node:test";
import assert from "node:assert/strict";
import { offlineWorkReportSchema } from "./offline-schema.ts";

const validReport = {
  id: "72a8ea7d-90b4-40d1-8104-8e24ee4f3bc1",
  orderNumber: "AU-2026-00123",
  reportDate: "2026-12-04",
  workPerformed: "Treppenhausbeleuchtung geprüft und Leuchtmittel ersetzt.",
  usedMaterial: "LED-Leuchtmittel",
  result: "Beleuchtung funktioniert.",
  openItems: "",
};

test("offline report payload accepts valid work report fields", () => {
  assert.equal(offlineWorkReportSchema.parse(validReport).orderNumber, "AU-2026-00123");
});

test("offline report payload rejects invalid dates, oversized fields, and client-supplied identity", () => {
  assert.equal(offlineWorkReportSchema.safeParse({ ...validReport, reportDate: "2026-02-30" }).success, false);
  assert.equal(offlineWorkReportSchema.safeParse({ ...validReport, workPerformed: "x".repeat(5001) }).success, false);
  assert.equal(offlineWorkReportSchema.safeParse({ ...validReport, userId: "attacker" }).success, false);
});
