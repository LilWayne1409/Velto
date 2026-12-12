export type InvoiceStatus =
  | "open"
  | "partially_paid"
  | "paid"
  | "overdue"
  | "cancelled";

export const invoiceStatusLabels: Record<InvoiceStatus, string> = {
  open: "Offen",
  partially_paid: "Teilweise bezahlt",
  paid: "Bezahlt",
  overdue: "Überfällig",
  cancelled: "Storniert",
};

function getBerlinDate(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Europe/Berlin",
    year: "numeric",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getEffectiveInvoiceStatus({
  status,
  dueDate,
  paidAmount,
  grossAmount,
  now = new Date(),
}: {
  status: InvoiceStatus;
  dueDate: string | null;
  paidAmount: number;
  grossAmount: number;
  now?: Date;
}): InvoiceStatus {
  if (status === "paid" || status === "cancelled") return status;
  if (paidAmount > 0 && paidAmount >= grossAmount) return "paid";

  const hasOutstandingAmount = grossAmount - paidAmount > 0;
  if (hasOutstandingAmount && dueDate && dueDate < getBerlinDate(now)) {
    return "overdue";
  }

  if (status === "overdue") {
    return paidAmount > 0 ? "partially_paid" : "open";
  }

  return status;
}
