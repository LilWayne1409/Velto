import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { customerFromReviewSchema, saveCustomerFromReview } from "./customer-from-review.ts";

const customerId = "11111111-1111-4111-8111-111111111111";
const values = {
  customerId: null,
  name: "Kunde A",
  contactName: "Kontakt",
  email: "kontakt@example.test",
  phone: "030 123",
  address: "Musterstraße",
};

test("explicit customer creation persists reviewed contact data within the organization", async (t) => {
  const methods: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(url.hostname, "supabase.test");
    const method = init?.method ?? "GET";
    methods.push(method);
    if (method === "GET") {
      assert.equal(url.searchParams.get("organization_id"), "eq.org-a");
      assert.equal(url.searchParams.get("email"), "ilike.kontakt@example.test");
      return new Response("[]", { status: 200 });
    }
    const body = JSON.parse(String(init?.body));
    assert.equal(body.organization_id, "org-a");
    assert.equal(body.created_by, "user-a");
    assert.equal(body.contact_name, values.contactName);
    assert.equal(body.email, values.email);
    return new Response(JSON.stringify([{ id: customerId, ...body }]), { status: 201 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  const result = await saveCustomerFromReview(client, "org-a", "user-a", customerFromReviewSchema.parse(values));
  assert.equal(result.email, values.email);
  assert.deepEqual(methods, ["GET", "POST"]);
});

test("existing customer updates are tenant-scoped and do not create a replacement", async (t) => {
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(url.searchParams.get("organization_id"), "eq.org-a");
    if (init?.method !== "PATCH") {
      assert.equal(url.searchParams.get("id"), `neq.${customerId}`);
      return new Response("[]", { status: 200 });
    }
    assert.equal(url.searchParams.get("id"), `eq.${customerId}`);
    assert.equal(url.searchParams.get("is_archived"), "eq.false");
    const body = JSON.parse(String(init.body));
    assert.equal(body.organization_id, undefined);
    return new Response(JSON.stringify([{ id: customerId, ...body }]), { status: 200 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  const result = await saveCustomerFromReview(client, "org-a", "user-a", customerFromReviewSchema.parse({ ...values, customerId }));
  assert.equal(result.id, customerId);
  assert.equal(result.contactName, values.contactName);
});

test("duplicate email and invalid input cannot create a customer", async (t) => {
  let writes = 0;
  t.mock.method(globalThis, "fetch", async (_input: string | URL | Request, init?: RequestInit) => {
    if (init?.method === "POST") writes += 1;
    return new Response(JSON.stringify([{ id: customerId }]), { status: 200 });
  });
  const client = createClient("https://supabase.test", "synthetic-key", { auth: { persistSession: false } });
  await assert.rejects(saveCustomerFromReview(client, "org-a", "user-a", customerFromReviewSchema.parse(values)), /bereits bei einem Kunden/);
  assert.equal(writes, 0);
  assert.equal(customerFromReviewSchema.safeParse({ ...values, email: "nicht-gueltig" }).success, false);
});
