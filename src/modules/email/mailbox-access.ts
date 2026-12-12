import { selectOrganizationMembership } from "../../lib/organization-context.ts";

type MailboxMembership = {
  organization_id: string;
  role: unknown;
};

export function selectMailboxManager(
  memberships: readonly MailboxMembership[],
  selectedOrganizationId?: string,
): MailboxMembership | undefined {
  const membership = selectOrganizationMembership(memberships, selectedOrganizationId);
  if (!membership || !membership.role || typeof membership.role !== "object") return undefined;
  if (!("key" in membership.role)) return undefined;
  return membership.role.key === "owner" || membership.role.key === "admin"
    ? membership
    : undefined;
}

export function matchesMailboxOAuthContext(
  context: { userId: string; organizationId: string },
  userId: string | undefined,
  organizationId: string | undefined,
) {
  return Boolean(userId && organizationId)
    && context.userId === userId
    && context.organizationId === organizationId;
}
