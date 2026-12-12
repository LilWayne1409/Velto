import { cookies } from "next/headers";
import { organizationCookieName } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { selectMailboxManager } from "./mailbox-access";

export type MailboxManagerContext =
  | { authorized: false; status: 401 | 403 | 503 }
  | {
      authorized: true;
      supabase: Awaited<ReturnType<typeof createClient>>;
      userId: string;
      organizationId: string;
    };

export async function getMailboxManagerContext(): Promise<MailboxManagerContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { authorized: false, status: 401 };

  const { data: memberships, error } = await supabase
    .from("organization_members")
    .select("organization_id, role:roles(key)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("created_at");

  if (error) {
    console.error("Could not verify mailbox manager membership", {
      code: error.code,
    });
    return { authorized: false, status: 503 };
  }
  const selectedOrganizationId = (await cookies()).get(organizationCookieName)?.value;
  const membership = selectMailboxManager(memberships ?? [], selectedOrganizationId);
  if (!membership) return { authorized: false, status: 403 };

  return {
    authorized: true,
    supabase,
    userId: user.id,
    organizationId: membership.organization_id,
  };
}
