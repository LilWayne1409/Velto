import test from "node:test";
import assert from "node:assert/strict";
import { selectOrganizationMembership } from "./organization-context.ts";

const memberships = [
  { organization_id: "org-a", role: "owner" },
  { organization_id: "org-b", role: "employee" },
];

test("organization selection honors a preferred active membership", () => {
  assert.equal(
    selectOrganizationMembership(memberships, "org-b"),
    memberships[1],
  );
});

test("invalid or stale organization selection falls back to an active membership", () => {
  assert.equal(
    selectOrganizationMembership(memberships, "org-not-a-member"),
    memberships[0],
  );
  assert.equal(selectOrganizationMembership([], "org-b"), undefined);
});
