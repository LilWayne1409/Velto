import test from "node:test";
import assert from "node:assert/strict";
import { CUSTOMER_PAGE_SIZE, customerPageHref, pageRange, parseCustomerPages } from "./pagination.ts";

test("independent page links preserve the other section positions", () => {
  const pages = parseCustomerPages({ ordersPage: "3", documentsPage: "2" });
  assert.ok(pages);
  assert.equal(customerPageHref("customer", pages, "ordersPage", 4), "/customers/customer?ordersPage=4&documentsPage=2#ordersPage");
  assert.equal(customerPageHref("customer", pages, "documentsPage", 1), "/customers/customer?ordersPage=3#documentsPage");
  assert.deepEqual(pageRange(4), { start: 3 * CUSTOMER_PAGE_SIZE, end: 4 * CUSTOMER_PAGE_SIZE });
});

test("invalid or overflowing pages are rejected", () => {
  for (const value of ["0", "-1", "1.5", "1x", "999999999999999999", ["1", "2"]]) {
    assert.equal(parseCustomerPages({ ordersPage: value }), null);
  }
});
