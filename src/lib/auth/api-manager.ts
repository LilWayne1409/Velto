import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { organizationCookieName } from "@/lib/auth";
import { selectOrganizationMembership } from "@/lib/organization-context";

export async function getApiManagerContext() {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return {
      response: NextResponse.json(
        { error: "Supabase ist nicht konfiguriert." },
        { status: 503 },
      ),
    } as const;
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      response: NextResponse.json(
        { error: "Bitte zuerst anmelden." },
        { status: 401 },
      ),
    } as const;
  }

  const cookieStore = await cookies();
  const selectedOrganizationId =
    cookieStore.get(organizationCookieName)?.value;
  const { data: memberships, error: membershipError } = await supabase
    .from("organization_members")
    .select("organization_id,role:roles(key)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("created_at");

  if (membershipError) {
    console.error("Could not verify API manager membership", {
      code: membershipError.code,
    });
    return {
      response: NextResponse.json(
        { error: "Mitgliedschaft konnte nicht geprüft werden." },
        { status: 503 },
      ),
    } as const;
  }

  const membership = selectOrganizationMembership(
    memberships ?? [],
    selectedOrganizationId,
  );
  if (!membership) {
    return {
      response: NextResponse.json(
        { error: "Nur Owner und Admin dürfen diese Aktion ausführen." },
        { status: 403 },
      ),
    } as const;
  }

  const role: unknown = membership.role;
  const roleKey =
    typeof role === "object" &&
    role !== null &&
    "key" in role &&
    typeof role.key === "string"
      ? role.key
      : null;
  if (!roleKey || !["owner", "admin"].includes(roleKey)) {
    return {
      response: NextResponse.json(
        { error: "Nur Owner und Admin dürfen diese Aktion ausführen." },
        { status: 403 },
      ),
    } as const;
  }

  return {
    supabase,
    user,
    organizationId: membership.organization_id,
  } as const;
}
