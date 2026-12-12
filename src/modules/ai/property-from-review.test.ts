import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { propertyFromReviewSchema, savePropertyFromReview } from "./property-from-review.ts";

const customerId = "11111111-1111-4111-8111-111111111111";
const propertyId = "22222222-2222-4222-8222-222222222222";
const input = { propertyId: null, customerId, name: "Standort A", address: "Musterstraße 1" };

test("explicit property creation persists the reviewed details for the tenant and customer", async (t) => {
  const methods: string[] = [];
  t.mock.method(globalThis, "fetch", async (request: string | URL | Request, init?: RequestInit) => {
    const url = new URL(request instanceof Request ? request.url : String(request));
    assert.equal(url.hostname, "supabase.test");
    const method = init?.method ?? "GET";
    methods.push(method);
    if (method === "GET") {
      assert.equal(url.pathname, "/rest/v1/customers");
      assert.equal(url.searchParams.get("organization_id"), "eq.org-a");
      assert.equal(url.searchParams.get("id"), `eq.${customerId}`);
      assert.equal(url.searchParams.get("is_archived"), "eq.false");
      return new Response(JSON.stringify([{ id: customerId }]), { status: 200 });
    }
    assert.equal(url.pathname, "/rest/v1/properties");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.organization_id, "org-a");
    assert.equal(body.customer_id, customerId);
    assert.equal(body.created_by, "user-a");
    assert.equal(body.address, input.address);
    return new Response(JSON.stringify([{ id: propertyId, ...body }]), { status: 201 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  const result = await savePropertyFromReview(client, "org-a", "user-a", propertyFromReviewSchema.parse(input));
  assert.equal(result.address, input.address);
  assert.deepEqual(methods, ["GET", "POST"]);
});

test("existing property updates remain scoped to its active customer and preserve other fields", async (t) => {
  t.mock.method(globalThis, "fetch", async (request: string | URL | Request, init?: RequestInit) => {
    const url = new URL(request instanceof Request ? request.url : String(request));
    assert.equal(url.searchParams.get("organization_id"), "eq.org-a");
    if (init?.method !== "PATCH") return new Response(JSON.stringify([{ id: customerId }]), { status: 200 });
    assert.equal(url.searchParams.get("id"), `eq.${propertyId}`);
    assert.equal(url.searchParams.get("customer_id"), `eq.${customerId}`);
    assert.equal(url.searchParams.get("is_archived"), "eq.false");
    const body = JSON.parse(String(init.body));
    assert.deepEqual(body, { name: input.name, address: input.address });
    return new Response(JSON.stringify([{ id: propertyId, customer_id: customerId, ...body }]), { status: 200 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  const result = await savePropertyFromReview(client, "org-a", "user-a", propertyFromReviewSchema.parse({ ...input, propertyId }));
  assert.equal(result.id, propertyId);
  assert.equal(result.customerId, customerId);
});

test("an inaccessible customer or wrong-customer property cannot be saved", async (t) => {
  let accessible = false;
  let writes = 0;
  t.mock.method(globalThis, "fetch", async (_request: string | URL | Request, init?: RequestInit) => {
    if (init?.method === "PATCH") {
      writes += 1;
      return new Response("[]", { status: 200 });
    }
    return new Response(JSON.stringify(accessible ? [{ id: customerId }] : []), { status: 200 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  await assert.rejects(savePropertyFromReview(client, "org-a", "user-a", propertyFromReviewSchema.parse(input)), /Kunde ist nicht mehr aktiv/);
  assert.equal(writes, 0);
  accessible = true;
  await assert.rejects(savePropertyFromReview(client, "org-a", "user-a", propertyFromReviewSchema.parse({ ...input, propertyId })), /gehört nicht zum ausgewählten Kunden/);
  assert.equal(propertyFromReviewSchema.safeParse({ ...input, name: "" }).success, false);
});

test("database failure is reported without a success response", async (t) => {
  t.mock.method(globalThis, "fetch", async (_request: string | URL | Request, init?: RequestInit) =>
    init?.method === "POST"
      ? new Response(JSON.stringify({ code: "23503" }), { status: 409 })
      : new Response(JSON.stringify([{ id: customerId }]), { status: 200 }));
  t.mock.method(console, "error", () => {});
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  await assert.rejects(savePropertyFromReview(client, "org-a", "user-a", propertyFromReviewSchema.parse(input)), /Bitte lade die Seite neu/);
});
