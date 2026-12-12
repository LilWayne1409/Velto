import { AppShell } from "@/components/layout/app-shell";
import { NotificationCountsProvider } from "@/components/layout/notification-counts";
import { DashboardThemeInitializer } from "@/components/theme/dashboard-theme-initializer";
import { requireOrganization } from "@/lib/auth";
import { connection } from "next/server";
import "@/components/layout/dashboard-theme.css";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  const { supabase, organizationId, organizationIds, role } = await requireOrganization();
  const { data: organizations, error } = await supabase
    .from("organizations")
    .select("id,name")
    .in("id", organizationIds)
    .order("name");
  if (error) {
    console.error("Could not load available organizations", { code: error.code });
    throw new Error("Die Unternehmensliste konnte nicht geladen werden.");
  }
  const organization = organizations.find((item) => item.id === organizationId);
  if (!organization) {
    throw new Error("Das aktive Unternehmen konnte nicht geladen werden.");
  }

  return (
    <div data-dashboard-theme className="min-h-screen" suppressHydrationWarning>
      <DashboardThemeInitializer />
      <NotificationCountsProvider key={organization.id}>
        <AppShell
          organizationId={organization.id}
          organizationName={organization.name}
          organizations={organizations}
          role={role}
        >
          {children}
        </AppShell>
      </NotificationCountsProvider>
    </div>
  );
}
