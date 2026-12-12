import { OrderPriorityBadge } from "@/components/orders/order-badges";

const statuses: Record<string, { label: string; tone: string }> = {
  received: { label: "Eingegangen", tone: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200" },
  needs_review: { label: "Prüfung erforderlich", tone: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  processed: { label: "Verarbeitet", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200" },
  failed: { label: "Fehler", tone: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-200" },
  ignored: { label: "Ignoriert", tone: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200" },
};

export const emailPriorityLabels: Record<string, string> = {
  low: "Niedrig",
  normal: "Normal",
  high: "Hoch",
  urgent: "Kritisch",
};

export function EmailStatusBadge({ status }: { status: string }) {
  const item = statuses[status];
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${item?.tone ?? "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200"}`}>{item?.label ?? status}</span>;
}

export function EmailPriorityBadge({ priority, showPrefix = true }: { priority: string; showPrefix?: boolean }) {
  return <OrderPriorityBadge priority={priority} label={emailPriorityLabels[priority] ?? priority} showPrefix={showPrefix} />;
}
