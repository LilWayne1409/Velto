export function selectOrganizationMembership<
  T extends { organization_id: string },
>(memberships: readonly T[], preferredOrganizationId?: string): T | undefined {
  return (
    memberships.find(
      (membership) =>
        membership.organization_id === preferredOrganizationId,
    ) ?? memberships[0]
  );
}
