import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { selectOrganizationMembership } from "@/lib/organization-context";

export const organizationCookieName = "velto_scope_organization";

export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");
  return { supabase, user };
}

export async function requireOrganization() {
  const { supabase, user } = await requireUser();
  const cookieStore = await cookies();
  const selectedOrganizationId = cookieStore.get(organizationCookieName)?.value;
  const { data: memberships, error } = await supabase
    .from("organization_members")
    .select("organization_id, role:roles(key), organizations(id, name)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("created_at");

  if (error) {
    console.error("Failed to load organization membership", {
      code: error.code,
    });
    throw new Error(
      "Die Unternehmenszuordnung konnte nicht geprüft werden. Bitte prüfe die Datenbankmigrationen und RLS-Policies.",
    );
  }

  const activeMemberships = memberships ?? [];
  const membership = selectOrganizationMembership(
    activeMemberships,
    selectedOrganizationId,
  );
  if (!membership) redirect("/register");

  return {
    supabase,
    user,
    organizationId: membership.organization_id as string,
    role: (membership.role as unknown as { key: string }).key,
    organizationIds: activeMemberships.map(
      (candidate) => candidate.organization_id,
    ),
  };
}

