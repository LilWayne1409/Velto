import Link from "next/link";
import {
  BriefcaseBusiness,
  Building2,
  LayoutDashboard,
  ReceiptText,
  Settings,
  Users,
  ClipboardCheck,
  LogOut,
  Mail,
  Menu,
  X,
  ChartNoAxesCombined,
  Search,
  CalendarClock,
} from "lucide-react";
import { NetworkStatus } from "@/components/pwa/network-status";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { MobileNavigationMenu } from "@/components/layout/mobile-navigation-menu";
import { NotificationBadge } from "@/components/layout/notification-counts";
import { switchOrganization } from "@/app/(dashboard)/actions";

const navigation = [
  { href: "/search", label: "Globale Suche", icon: Search },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/orders", label: "Aufträge", icon: BriefcaseBusiness },
  { href: "/customers", label: "Kunden", icon: Users },
  { href: "/properties", label: "Einsatzorte", icon: Building2 },
  { href: "/inbox", label: "E-Mail-Eingang", icon: Mail },
  { href: "/work-reports", label: "Arbeitsberichte", icon: ClipboardCheck },
  { href: "/reminders", label: "Erinnerungen", icon: CalendarClock },
  { href: "/analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { href: "/invoices", label: "Rechnungen", icon: ReceiptText },
  { href: "/employees", label: "Mitarbeiter", icon: Users },
  { href: "/settings", label: "Einstellungen", icon: Settings },
];

export function AppShell({
  children,
  organizationId,
  organizationName,
  organizations,
  role,
}: {
  children: React.ReactNode;
  organizationId: string;
  organizationName: string;
  organizations: Array<{ id: string; name: string }>;
  role: string;
}) {
  const visibleNavigation = navigation.filter((item) =>
    item.href !== "/analytics" || role === "owner" || role === "admin",
  );
  return (
    <div className="dashboard-workspace min-h-screen bg-slate-50 md:grid md:grid-cols-[248px_1fr]">
      <aside className="dashboard-sidebar hidden border-r border-slate-200 bg-slate-950 px-4 py-5 text-white md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:self-start print:hidden!">
        <Link href="/dashboard" className="mb-8 flex shrink-0 items-center gap-3 px-2">
          <span className="dashboard-brand grid h-9 w-9 place-items-center rounded-lg bg-emerald-500 font-bold">
            V
          </span>
          <span className="font-semibold">Velto Scope</span>
        </Link>
        <nav aria-label="Hauptnavigation" tabIndex={0} className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {visibleNavigation.filter((item) => item.href !== "/settings").map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="dashboard-nav-link flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-300 transition hover:bg-white/8 hover:text-white"
            >
              <item.icon className="h-4 w-4" />
              {item.label}
              {item.href === "/orders" && <NotificationBadge kind="order" />}
              {item.href === "/inbox" && <NotificationBadge kind="email" />}
              {item.href === "/work-reports" && <NotificationBadge kind="workReport" />}
            </Link>
          ))}
        </nav>
        <div className="max-h-[calc(100%-7rem)] shrink-0 overflow-y-auto border-t border-white/10 px-2 pt-4">
          <p className="text-xs text-slate-400">Aktuelles Unternehmen</p>
          <p className="mt-1 truncate text-sm">{organizationName}</p>
          {organizations.length > 1 && (
            <form action={switchOrganization} className="mt-3 space-y-2">
              <label className="sr-only" htmlFor="organization-switcher-desktop">
                Unternehmen wechseln
              </label>
              <select
                id="organization-switcher-desktop"
                name="organizationId"
                defaultValue={organizationId}
                className="h-9 w-full rounded-lg border border-white/15 bg-slate-900 px-2 text-sm text-white"
              >
                {organizations.map((organization) => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="text-xs font-medium text-slate-300 hover:text-white"
              >
                Unternehmen wechseln
              </button>
            </form>
          )}
          <div className="mt-3 flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/settings"
              className="flex items-center gap-2 text-sm text-slate-300 hover:text-white"
            >
              <Settings className="h-4 w-4" />
              Einstellungen
            </Link>
          </div>
          <form action="/auth/signout" method="post" className="mt-4">
            <button className="flex items-center gap-2 text-sm text-slate-400 hover:text-white">
              <LogOut className="h-4 w-4" />
              Abmelden
            </button>
          </form>
        </div>
      </aside>
      <main className="dashboard-content min-w-0">
        <NetworkStatus />
        <header className="dashboard-mobile-header relative flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5 md:hidden">
          <Link href="/dashboard" className="font-semibold text-slate-900">
            Velto Scope
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <MobileNavigationMenu>
            <summary className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
              <span className="sr-only">Navigation öffnen</span>
              <Menu className="h-5 w-5 group-open:hidden" />
              <X className="hidden h-5 w-5 group-open:block" />
            </summary>
            <nav aria-label="Mobile Navigation" className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-5rem)] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
              <p className="truncate px-3 py-2 text-xs text-slate-500">
                {organizationName}
              </p>
              {organizations.length > 1 && (
                <form action={switchOrganization} className="space-y-2 border-b border-slate-100 px-3 py-3">
                  <label className="sr-only" htmlFor="organization-switcher-mobile">
                    Unternehmen wechseln
                  </label>
                  <select
                    id="organization-switcher-mobile"
                    name="organizationId"
                    defaultValue={organizationId}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                  >
                    {organizations.map((organization) => (
                      <option key={organization.id} value={organization.id}>
                        {organization.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="text-sm font-medium text-slate-700 hover:text-slate-950"
                  >
                    Unternehmen wechseln
                  </button>
                </form>
              )}
              {visibleNavigation.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-100"
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                  {item.href === "/orders" && <NotificationBadge kind="order" />}
                  {item.href === "/inbox" && <NotificationBadge kind="email" />}
                  {item.href === "/work-reports" && <NotificationBadge kind="workReport" />}
                </Link>
              ))}
              <form action="/auth/signout" method="post" className="mt-2 border-t border-slate-100 pt-2">
                <button
                  type="submit"
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-slate-600 hover:bg-slate-100"
                >
                  <LogOut className="h-4 w-4" />
                  Abmelden
                </button>
              </form>
            </nav>
            </MobileNavigationMenu>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
