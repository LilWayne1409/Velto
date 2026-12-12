import test from "node:test";
import assert from "node:assert/strict";
import { offlineOrderRequestSchema } from "./offline-request-schema.ts";

const validRequest = {
  id: "72a8ea7d-90b4-40d1-8104-8e24ee4f3bc1",
  title: "Treppenhausbeleuchtung prüfen",
  description: "Beleuchtung im Erdgeschoss ausgefallen.",
  customerName: "Muster Hausverwaltung",
  propertyAddress: "Musterstraße 12, 10115 Berlin",
  contactName: "Max Mustermann",
  contactPhone: "030 12345678",
  contactEmail: "max@example.test",
  requestedDate: "2026-12-05",
  priority: "normal",
};

test("offline order request accepts a valid intake", () => {
  assert.equal(offlineOrderRequestSchema.parse(validRequest).customerName, "Muster Hausverwaltung");
});

test("offline order request rejects invalid dates, email, oversized fields, and client identity", () => {
  assert.equal(offlineOrderRequestSchema.safeParse({ ...validRequest, requestedDate: "2026-02-30" }).success, false);
  assert.equal(offlineOrderRequestSchema.safeParse({ ...validRequest, contactEmail: "not-an-email" }).success, false);
  assert.equal(offlineOrderRequestSchema.safeParse({ ...validRequest, description: "x".repeat(5001) }).success, false);
  assert.equal(offlineOrderRequestSchema.safeParse({ ...validRequest, organizationId: "attacker" }).success, false);
});
