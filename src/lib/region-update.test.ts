import test from "node:test";
import assert from "node:assert/strict";
import { updateOrganizationRegion } from "./region-update.ts";

function store(options: { currency?: string; ready?: boolean; update?: boolean } = {}) {
  const calls: string[] = [];
  return {
    calls,
    async getCurrency(id: string) { calls.push(`read:${id}`); return options.currency ?? "EUR"; },
    async isCurrencyDefaultReady() { calls.push("ready"); return options.ready ?? false; },
    async update(id: string, values: { currency: string; timezone: string }) {
      calls.push(`update:${id}:${values.currency}:${values.timezone}`);
      return options.update ?? true;
    },
  };
}

test("only owners may change the region and invalid values never reach storage", async () => {
  const db = store();
  assert.equal(await updateOrganizationRegion("admin", "tenant-a", { currency: "EUR", timezone: "UTC" }, db), "forbidden");
  assert.equal(await updateOrganizationRegion("owner", "tenant-a", { currency: "JPY", timezone: "UTC" }, db), "invalid");
  assert.deepEqual(db.calls, []);
});

test("non-EUR changes require the database migration", async () => {
  const db = store();
  assert.equal(await updateOrganizationRegion("owner", "tenant-a", { currency: "CHF", timezone: "UTC" }, db), "migration");
  assert.deepEqual(db.calls, ["read:tenant-a", "ready"]);
});

test("a region change only updates the active organization and reports storage failure", async () => {
  const db = store({ ready: true });
  assert.equal(await updateOrganizationRegion("owner", "tenant-a", { currency: "USD", timezone: "Europe/London" }, db), "saved");
  assert.deepEqual(db.calls, ["read:tenant-a", "ready", "update:tenant-a:USD:Europe/London"]);
  const failed = store({ update: false });
  assert.equal(await updateOrganizationRegion("owner", "tenant-b", { currency: "EUR", timezone: "UTC" }, failed), "error");
});

test("timezone changes remain available without the migration", async () => {
  const db = store();
  assert.equal(await updateOrganizationRegion("owner", "tenant-a", { currency: "EUR", timezone: "UTC" }, db), "saved");
  assert.deepEqual(db.calls, ["read:tenant-a", "update:tenant-a:EUR:UTC"]);
  const legacy = store({ currency: "GBP" });
  assert.equal(await updateOrganizationRegion("owner", "tenant-b", { currency: "GBP", timezone: "UTC" }, legacy), "saved");
  assert.deepEqual(legacy.calls, ["read:tenant-b", "update:tenant-b:GBP:UTC"]);
});
