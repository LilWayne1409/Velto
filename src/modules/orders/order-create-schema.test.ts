import test from "node:test";
import assert from "node:assert/strict";
import { orderCreateSchema } from "./order-create-schema.ts";
import { getCustomerProperties } from "./customer-properties.ts";

const validOrder = {
  title: "Treppenhaus reinigen",
  description: "",
  customer_id: "72a8ea7d-90b4-40d1-8104-8e24ee4f3bc1",
  property_id: "",
  requested_date: "",
  priority: "normal",
};

test("order accepts an optional property and valid or empty appointment date", () => {
  assert.equal(orderCreateSchema.safeParse(validOrder).success, true);
  assert.equal(orderCreateSchema.safeParse({
    ...validOrder,
    property_id: "868000ad-a737-4f66-9a7f-387a49872225",
    requested_date: "2028-02-29",
  }).success, true);
});

test("order rejects invalid calendar dates and invalid customer or property IDs", () => {
  for (const patch of [
    { requested_date: "2026-02-29" },
    { requested_date: "tomorrow" },
    { customer_id: "invalid" },
    { property_id: "invalid" },
  ]) {
    assert.equal(orderCreateSchema.safeParse({ ...validOrder, ...patch }).success, false);
  }
});

test("the order form offers only properties belonging to the selected customer", () => {
  const properties = [
    { id: "a1", customer_id: "a" },
    { id: "b1", customer_id: "b" },
    { id: "a2", customer_id: "a" },
  ];
  assert.deepEqual(getCustomerProperties(properties, "a").map((property) => property.id), ["a1", "a2"]);
  assert.deepEqual(getCustomerProperties(properties, "b").map((property) => property.id), ["b1"]);
  assert.deepEqual(getCustomerProperties(properties, "other"), []);
});
