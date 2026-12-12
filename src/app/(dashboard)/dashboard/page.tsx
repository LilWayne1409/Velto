import Link from "next/link";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { OrderStatusBadge } from "@/components/orders/order-badges";
import { NotificationBadge } from "@/components/layout/notification-counts";
import { formatDate, formatDateTime, formatCurrency } from "@/lib/format";
import { getOrganizationTimezone } from "@/lib/region";
import { isReminderMigrationMissing } from "@/modules/reminders/reminder-schema";
import { dueRemindersQuery } from "@/modules/reminders/reminder-queries";
import {
  getEffectiveInvoiceStatus,
  invoiceStatusLabels,
} from "@/lib/invoice-status";
import {
  ClipboardPlus,
  Clock3,
  CheckCircle2,
  AlertTriangle,
  Mail,
  Bell,
} from "lucide-react";

async function markNotificationRead(formData: FormData) {
  "use server";

  const parsedNotificationId = z
    .string()
    .uuid()
    .safeParse(formData.get("notificationId"));
  if (!parsedNotificationId.success) {
    throw new Error("Ungültige Benachrichtigung.");
  }

  const { supabase, organizationId, user } = await requireOrganization();
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", parsedNotificationId.data)
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("Could not mark notification as read", {
      code: error?.code,
    });
    throw new Error("Die Benachrichtigung konnte nicht aktualisiert werden.");
  }

  revalidatePath("/dashboard");
}

export default async function DashboardPage() {
  const { supabase, organizationId, role, user } = await requireOrganization();
  const timezone = await getOrganizationTimezone(supabase, organizationId);
  const isManager = ["owner", "admin"].includes(role);
  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const datePart = (type: "year" | "month" | "day") =>
    dateParts.find((part) => part.type === type)?.value ?? "";
  const today = `${datePart("year")}-${datePart("month")}-${datePart("day")}`;

  const [
    allOrders,
    newOrders,
    activeOrders,
    doneOrders,
    overdueOrders,
    invoices,
    activities,
    newEmails,
    pendingDrafts,
    pendingReports,
    pendingOfflineRequests,
    notifications,
    reminders,
  ] = await Promise.all([
    supabase
      .from("orders")
      .select("id,status,requested_date,title,created_at")
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .eq("status", "new"),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .eq("status", "in_progress"),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .eq("status", "completed"),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .lt("requested_date", today)
      .neq("status", "completed")
      .neq("status", "cancelled"),
    supabase
      .from("invoices")
      .select("id,status,gross_amount,paid_amount,due_date,currency")
      .eq("organization_id", organizationId),
    supabase
      .from("order_activities")
      .select("id,order_id,event_type,created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .in("processing_status", ["received", "needs_review"]),
    isManager
      ? supabase
          .from("order_drafts")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("status", "pending_review")
      : Promise.resolve({ count: 0, error: null }),
    isManager
      ? supabase
          .from("work_reports")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("status", "submitted")
      : Promise.resolve({ count: 0, error: null }),
    isManager
      ? supabase
          .from("offline_order_requests")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("status", "pending_review")
      : Promise.resolve({ count: 0, error: null }),
    supabase
      .from("notifications")
      .select("id,type,title,message,entity_type,entity_id,created_at")
      .eq("organization_id", organizationId)
      .eq("user_id", user.id)
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(8),
    dueRemindersQuery(supabase, organizationId, user.id, new Date().toISOString()),
  ]);

  const queryErrors = [
    allOrders.error,
    newOrders.error,
    activeOrders.error,
    doneOrders.error,
    overdueOrders.error,
    invoices.error,
    activities.error,
    newEmails.error,
    pendingDrafts.error,
    pendingReports.error,
    pendingOfflineRequests.error,
    notifications.error,
    isReminderMigrationMissing(reminders.error) ? null : reminders.error,
  ].filter(Boolean);
  if (queryErrors.length > 0) {
    console.error("Could not load dashboard metrics", {
      codes: queryErrors.map((error) => error?.code),
    });
    throw new Error("Dashboard-Daten konnten nicht vollständig geladen werden.");
  }

  const orderData = allOrders.data ?? [];
  const invoiceData = invoices.data ?? [];
  const activityData = activities.data ?? [];
  const counts = {
    new: newOrders.count ?? 0,
    progress: activeOrders.count ?? 0,
    done: doneOrders.count ?? 0,
    overdue: overdueOrders.count ?? 0,
  };
  const openInvoices = invoiceData
    .map((invoice) => ({
      ...invoice,
      effectiveStatus: getEffectiveInvoiceStatus({
        status: invoice.status,
        dueDate: invoice.due_date,
        paidAmount: Number(invoice.paid_amount),
        grossAmount: Number(invoice.gross_amount),
      }),
    }))
    .filter((invoice) =>
      ["open", "partially_paid", "overdue"].includes(invoice.effectiveStatus),
    );

  const cards = [
    { label: "Neue Aufträge", value: counts.new, icon: ClipboardPlus, tone: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300", accent: "bg-blue-500" },
    { label: "In Bearbeitung", value: counts.progress, icon: Clock3, tone: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300", accent: "bg-amber-500" },
    { label: "Erledigt", value: counts.done, icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", accent: "bg-emerald-500" },
    { label: "Überfällig", value: counts.overdue, icon: AlertTriangle, tone: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300", accent: "bg-red-500" },
    { label: "Neue E-Mails", value: newEmails.count ?? 0, icon: Mail, tone: "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300", accent: "bg-violet-500" },
    ...(isManager
      ? [{
          label: "Freigaben",
          value:
            (pendingDrafts.count ?? 0) +
            (pendingReports.count ?? 0) +
            (pendingOfflineRequests.count ?? 0),
          icon: AlertTriangle,
          tone: "bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
          accent: "bg-orange-500",
        }]
      : []),
  ];

  return (
    <div className="mx-auto max-w-[1600px] p-5 text-slate-900 dark:text-slate-100 md:p-8">
      <div className="mb-7 border-b border-teal-100 pb-6 dark:border-teal-900">
        <p className="text-sm font-semibold text-teal-700 dark:text-teal-300">Übersicht</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">Dashboard</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {cards.map((card) => (
          <div key={card.label} className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <div className={`absolute inset-x-0 top-0 h-1 ${card.accent}`} />
            <div className={`mb-5 grid h-10 w-10 place-items-center rounded-xl ${card.tone}`}>
              <card.icon className="h-5 w-5" />
            </div>
            <p className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">{card.value}</p>
            <p className="mt-1 text-sm font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-700">
            <h2 className="font-semibold">Neueste Aufträge</h2>
          </div>
          {orderData.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="font-medium text-slate-700 dark:text-slate-300">Noch keine Aufträge</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Erstelle den ersten Auftrag über die Auftragsverwaltung.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-700">
              {orderData.map((order) => (
                <div key={order.id} className="flex items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <Link href={`/orders/${order.id}`} className="font-medium text-slate-900 hover:text-teal-700 hover:underline dark:text-slate-100 dark:hover:text-teal-300">
                      {order.title}
                    </Link>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(order.created_at, timezone)}
                    </p>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-700">
            <h2 className="font-semibold">Offene Rechnungen</h2>
          </div>
          <div className="p-5">
            {openInvoices.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Keine offenen Rechnungen.</p>
            ) : (
              openInvoices.map((invoice) => (
                <Link
                  key={invoice.id}
                  href={`/invoices/${invoice.id}`}
                  className="flex justify-between gap-3 border-b border-slate-100 py-3 transition-colors last:border-0 hover:text-teal-700 dark:border-slate-700 dark:hover:text-teal-300"
                >
                  <span className="text-sm text-slate-600 dark:text-slate-300">
                    {invoiceStatusLabels[invoice.effectiveStatus]}
                  </span>
                  <span className="font-medium">
                    {formatCurrency(
                      Number(invoice.gross_amount) - Number(invoice.paid_amount),
                      invoice.currency,
                    )}
                  </span>
                </Link>
              ))
            )}
          </div>
        </section>
      </div>

      {activityData.length > 0 && (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h2 className="mb-4 font-semibold">Letzte Aktivitäten</h2>
          <div className="space-y-3">
            {activityData.map((activity) => (
              <Link
                key={activity.id}
                href={`/orders/${activity.order_id}`}
                className="block text-sm text-slate-600 transition-colors hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
              >
                {activity.event_type} · {formatDate(activity.created_at, timezone)}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-700">
          <h2 className="font-semibold">Fällige Erinnerungen</h2>
          <Link href="/reminders" className="text-sm font-medium text-teal-700 underline decoration-teal-300 underline-offset-4 hover:text-teal-900 dark:text-teal-300 dark:hover:text-teal-200">Alle Erinnerungen</Link>
        </div>
        {isReminderMigrationMissing(reminders.error) ? (
          <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Für Erinnerungen fehlt Migration 033_personal_reminders.sql.</p>
        ) : !reminders.data?.length ? (
          <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Keine fälligen Erinnerungen.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">{reminders.data.map((reminder) => (
            <li key={reminder.id} className="px-5 py-4">
              <Link href="/reminders" className="text-sm font-medium hover:underline">{reminder.title}</Link>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Fällig seit {formatDateTime(reminder.due_at, timezone)}</p>
            </li>
          ))}</ul>
        )}
      </section>

      <section id="notifications" className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-700">
          <Bell className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          <h2 className="font-semibold">Ungelesene Benachrichtigungen</h2>
          <NotificationBadge kind="all" />
        </div>
        {!notifications.data?.length ? (
          <p className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
            Keine ungelesenen Benachrichtigungen.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-700">
            {notifications.data.map((notification) => {
              const href =
                notification.entity_id && notification.entity_type === "order"
                  ? `/orders/${notification.entity_id}`
                  : notification.entity_id && notification.entity_type === "email"
                    ? `/inbox/${notification.entity_id}`
                    : notification.entity_id && notification.entity_type === "work_report"
                      ? `/work-reports/${notification.entity_id}`
                      : null;
              return (
                <article
                  key={notification.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div>
                    {href ? (
                      <Link
                        href={href}
                        className="font-medium text-slate-900 hover:text-teal-700 hover:underline dark:text-slate-100 dark:hover:text-teal-300"
                      >
                        {notification.title}
                      </Link>
                    ) : (
                      <p className="font-medium">{notification.title}</p>
                    )}
                    {notification.message && (
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{notification.message}</p>
                    )}
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(notification.created_at, timezone)}
                    </p>
                  </div>
                  <form action={markNotificationRead}>
                    <input type="hidden" name="notificationId" value={notification.id} />
                    <Button type="submit" variant="secondary">
                      Als gelesen markieren
                    </Button>
                  </form>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
