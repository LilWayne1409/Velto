export function canProcessExternalEmail({
  organizationConsent,
}: {
  organizationConsent: boolean;
}) {
  return organizationConsent;
}

export function canReanalyzeDraft(
  status: string | null,
  explicitlyConfirmed: boolean,
) {
  if (status === null) return true;
  return status === "rejected" && explicitlyConfirmed;
}
