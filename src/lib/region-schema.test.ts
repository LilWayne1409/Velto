import test from "node:test";
import assert from "node:assert/strict";
import { regionSchema } from "./region-schema.ts";

test("region accepts supported currencies and timezones", () => {
  assert.equal(regionSchema.safeParse({ currency: "CHF", timezone: "UTC" }).success, true);
  assert.equal(regionSchema.safeParse({ currency: "USD", timezone: "America/New_York" }).success, true);
});

test("region rejects unsupported or missing values", () => {
  assert.equal(regionSchema.safeParse({ currency: "JPY", timezone: "UTC" }).success, false);
  assert.equal(regionSchema.safeParse({ currency: "EUR", timezone: "Asia/Tokyo" }).success, false);
  assert.equal(regionSchema.safeParse({ currency: "EUR", timezone: null }).success, false);
});
