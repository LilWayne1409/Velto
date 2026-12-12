import test from "node:test";
import assert from "node:assert/strict";
import { mayEditOrder, orderEditSchema, orderStatusSchema } from "./order-edit-schema.ts";
import { orderEditErrorMessage } from "./order-edit-error.ts";

const customer = "72a8ea7d-90b4-40d1-8104-8e24ee4f3bc1";
const property = "868000ad-a737-4f66-9a7f-387a49872225";
const employee = "c789fa5b-52b0-4dd7-b70e-a16da1f78c45";
const valid = {
  title: "Treppenhaus reinigen", description: "", customer_id: customer,
  property_id: property, contact_name: "", contact_phone: "", contact_email: "",
  requested_date: "2028-02-29", requested_time: "14:30", priority: "normal",
  agreed_price: "123,45", employee_ids: [employee],
};

test("validates optional fields, date, time and decimal amounts without changing currency", () => {
  assert.equal(orderEditSchema.safeParse(valid).success, true);
  assert.equal(orderEditSchema.safeParse({ ...valid, customer_id: "", property_id: "", requested_date: "", requested_time: "", agreed_price: "" }).success, true);
  for (const patch of [
    { requested_date: "2026-02-29" }, { requested_time: "25:00" },
    { requested_date: "", requested_time: "09:00" }, { agreed_price: "-1" },
    { agreed_price: "1.234" }, { agreed_price: "10000000000" },
    { contact_email: "not-an-email" }, { customer_id: "", property_id: property },
    { employee_ids: [employee, employee] }, { priority: "unknown" },
  ]) {
    assert.equal(orderEditSchema.safeParse({ ...valid, ...patch }).success, false, JSON.stringify(patch));
  }
});

test("only owner and admin can use the order editor", () => {
  assert.equal(mayEditOrder("owner"), true);
  assert.equal(mayEditOrder("admin"), true);
  assert.equal(mayEditOrder("employee"), false);
  assert.equal(mayEditOrder("other"), false);
});

test("status updates accept only existing order statuses", () => {
  for (const status of ["new", "in_progress", "completed", "cancelled"]) {
    assert.equal(orderStatusSchema.safeParse(status).success, true);
  }
  assert.equal(orderStatusSchema.safeParse("overdue").success, false);
  assert.equal(orderStatusSchema.safeParse("").success, false);
});

test("the known database error points to the corrective migration without exposing database details", () => {
  assert.match(orderEditErrorMessage({ code: "42P01", message: 'missing FROM-clause entry for table "edit_order_details"' }), /032_fix_order_detail_editing/);
  assert.match(orderEditErrorMessage({ code: "42P01", message: "other database error" }), /Fehlercode 42P01/);
  assert.doesNotMatch(orderEditErrorMessage({ code: "42P01", message: "secret detail" }), /secret detail/);
});
