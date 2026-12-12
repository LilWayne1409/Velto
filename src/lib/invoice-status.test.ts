import test from "node:test";
import assert from "node:assert/strict";
import { getEffectiveInvoiceStatus } from "./invoice-status.ts";

test("an unpaid invoice becomes overdue after its due date in Berlin", () => {
  assert.equal(
    getEffectiveInvoiceStatus({
      status: "open",
      dueDate: "2026-12-03",
      paidAmount: 0,
      grossAmount: 100,
      now: new Date("2026-12-04T12:00:00.000Z"),
    }),
    "overdue",
  );
});

test("an invoice due today is not overdue until the Berlin day ends", () => {
  assert.equal(
    getEffectiveInvoiceStatus({
      status: "open",
      dueDate: "2026-12-04",
      paidAmount: 0,
      grossAmount: 100,
      now: new Date("2026-12-04T22:59:00.000Z"),
    }),
    "open",
  );
  assert.equal(
    getEffectiveInvoiceStatus({
      status: "open",
      dueDate: "2026-12-04",
      paidAmount: 0,
      grossAmount: 100,
      now: new Date("2026-12-04T23:00:00.000Z"),
    }),
    "overdue",
  );
});

test("a partially paid invoice remains overdue while a balance is outstanding", () => {
  assert.equal(
    getEffectiveInvoiceStatus({
      status: "partially_paid",
      dueDate: "2026-12-03",
      paidAmount: 25,
      grossAmount: 100,
      now: new Date("2026-12-04T12:00:00.000Z"),
    }),
    "overdue",
  );
});

test("paid and cancelled invoices are never marked overdue", () => {
  const common = {
    dueDate: "2026-12-03",
    paidAmount: 0,
    grossAmount: 100,
    now: new Date("2026-12-04T12:00:00.000Z"),
  };
  assert.equal(getEffectiveInvoiceStatus({ ...common, status: "paid" }), "paid");
  assert.equal(getEffectiveInvoiceStatus({ ...common, status: "cancelled" }), "cancelled");
});
