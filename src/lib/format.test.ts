import test from "node:test";
import assert from "node:assert/strict";
import { formatCurrency, formatDate, formatDateTime } from "./format.ts";

test("formatDate returns a German date", () => {
  assert.equal(formatDate("2026-12-04"), "04.12.2026");
});

test("formatDate returns a placeholder for missing dates", () => {
  assert.equal(formatDate(null), "—");
});

test("formatDateTime formats timestamps in the German timezone", () => {
  assert.equal(
    formatDateTime("2026-12-04T19:30:00.000Z"),
    "04.12.26, 20:30",
  );
});

test("display timezone changes timestamp rendering but not calendar dates", () => {
  const timestamp = "2026-12-04T23:30:00.000Z";
  assert.equal(formatDate(timestamp, "Europe/Berlin"), "05.12.2026");
  assert.equal(formatDate(timestamp, "America/New_York"), "04.12.2026");
  assert.equal(formatDateTime(timestamp, "UTC"), "04.12.26, 23:30");
  assert.equal(formatDate("2026-12-04", "America/New_York"), "04.12.2026");
});
test("formatDateTime returns a placeholder for missing timestamps", () => {
  assert.equal(formatDateTime(null), "—");
});

test("formatCurrency formats EUR amounts for Germany", () => {
  assert.match(formatCurrency(1234.5), /1\.234,50/);
});

test("formatCurrency supports an invoice's selected currency", () => {
  assert.match(formatCurrency(1234.5, "CHF"), /1\.234,50/);
  assert.match(formatCurrency(1234.5, "CHF"), /CHF/);
});
