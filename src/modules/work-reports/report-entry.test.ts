import test from "node:test";
import assert from "node:assert/strict";
import { matchesReportSearch, selectReportOrder, workReportSchema } from "./report-entry.ts";

const orderId = "72a8ea7d-90b4-40d1-8104-8e24ee4f3bc1";
const report = {
  order_id: orderId,
  report_date: "2026-12-06",
  findings: "  Schalter beschädigt  ",
  work_performed: "Lampe geprüft",
  used_material: "",
  result: "",
  open_items: "Verkabelung prüfen",
};

test("onsite findings are validated and saved as text while optional fields remain compatible", () => {
  const parsed = workReportSchema.parse(report);
  assert.equal(parsed.findings, "Schalter beschädigt");
  assert.equal(workReportSchema.safeParse({ ...report, findings: "" }).success, true);
  assert.equal(workReportSchema.safeParse({ ...report, findings: "x".repeat(5001) }).success, false);
  assert.equal(workReportSchema.safeParse({ ...report, report_date: "2026-02-30" }).success, false);
});

test("only currently selectable orders can be preselected", () => {
  assert.deepEqual(selectReportOrder(orderId, [{ id: orderId }]), { orderId, unavailable: false });
  assert.deepEqual(selectReportOrder(orderId, []), { orderId: "", unavailable: true });
  assert.deepEqual(selectReportOrder("invalid", [{ id: orderId }]), { orderId: "", unavailable: true });
  assert.deepEqual(selectReportOrder(undefined, []), { orderId: "", unavailable: false });
});

test("reports remain listed when order access is lost and findings are searchable", () => {
  assert.equal(matchesReportSearch("", { work_performed: null, findings: null }, null), true);
  assert.equal(matchesReportSearch("schalter", { work_performed: null, findings: "Schalter beschädigt" }, null), true);
  assert.equal(matchesReportSearch("schalter", { work_performed: null, findings: null }, null), false);
});
