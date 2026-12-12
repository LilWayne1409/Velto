const statuses: Record<string, { label: string; tone: string }> = {
  new: { label: "Neu", tone: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200" },
  in_progress: { label: "In Bearbeitung", tone: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  completed: { label: "Erledigt", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200" },
  cancelled: { label: "Storniert", tone: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200" },
};

const priorities: Record<string, { label: string; tone: string }> = {
  low: { label: "Niedrig", tone: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200" },
  normal: { label: "Normal", tone: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200" },
  high: { label: "Hoch", tone: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  urgent: { label: "Dringend", tone: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-200" },
};

export function OrderStatusBadge({ status }: { status: string }) {
  const item = statuses[status];
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${item?.tone ?? "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200"}`}>{item?.label ?? status}</span>;
}

export function OrderPriorityBadge({ priority, label, showPrefix = true }: { priority: string; label?: string; showPrefix?: boolean }) {
  const item = priorities[priority];
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${item?.tone ?? "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200"}`}>{showPrefix && "Priorität: "}{label ?? item?.label ?? priority}</span>;
}
