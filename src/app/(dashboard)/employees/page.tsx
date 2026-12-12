import { requireOrganization } from "@/lib/auth";
import { getOrganizationTimezone } from "@/lib/region";
import {
  EmployeeInvitations,
  type EmployeeInvitationView,
} from "@/components/employees/employee-invitations";

export default async function EmployeesPage() {
  const { supabase, organizationId, role } = await requireOrganization();
  const isManager = ["owner", "admin"].includes(role);
  const timezone = await getOrganizationTimezone(supabase, organizationId);
  const { data: members, error: membersError } = await supabase
    .from("organization_members")
    .select("id,display_name,is_active,role:roles(name)")
    .eq("organization_id", organizationId)
    .order("created_at");

  if (membersError) {
    console.error("Could not load organization employees", {
      code: membersError.code,
    });
    throw new Error("Die Mitarbeiterliste konnte nicht geladen werden.");
  }

  let invitations: EmployeeInvitationView[] = [];
  let invitationMigrationMissing = false;
  if (isManager) {
    const { data, error } = await supabase
      .from("employee_invitations")
      .select("id,email,display_name,expires_at,accepted_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error?.code === "42P01" || error?.code === "PGRST205") {
      invitationMigrationMissing = true;
    } else if (error) {
      console.error("Could not load employee invitations", {
        code: error.code,
      });
      throw new Error("Die Mitarbeitereinladungen konnten nicht geladen werden.");
    } else {
      invitations = data.map((invitation) => ({
        id: invitation.id,
        email: invitation.email,
        displayName: invitation.display_name,
        expiresAt: invitation.expires_at,
        acceptedAt: invitation.accepted_at,
      }));
    }
  }

  return (
    <div className="p-5 md:p-8">
      <h1 className="text-2xl font-semibold">Mitarbeiter</h1>
      {isManager && invitationMigrationMissing && (
        <p className="mt-4 max-w-3xl rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
          Um Mitarbeiterkonten einzuladen, führe zuerst
          {" "}
          <code>supabase/migrations/008_employee_invitations.sql</code>
          {" "}
          im SQL Editor deines Supabase-Projekts aus.
        </p>
      )}
      {isManager && !invitationMigrationMissing && (
        <EmployeeInvitations initialInvitations={invitations} timezone={timezone} />
      )}
      <section className="mt-7 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {!members?.length ? (
          <div className="px-5 py-12 text-center text-sm text-slate-500">
            Keine Mitglieder gefunden.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {members.map((member) => (
              <div key={member.id} className="flex items-center justify-between px-5 py-4">
                <p className="font-medium">{member.display_name ?? "Unbenannter Benutzer"}</p>
                <span className="text-sm text-slate-500">
                  {(member.role as unknown as { name: string } | null)?.name}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                  {member.is_active ? "Aktiv" : "Inaktiv"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
