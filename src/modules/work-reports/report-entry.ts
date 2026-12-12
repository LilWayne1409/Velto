import { z } from "zod";

export const workReportSchema = z.object({
  order_id: z.string().uuid(),
  report_date: z.string().refine((value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsedDate = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
  }),
  findings: z.string().trim().max(5000),
  work_performed: z.string().trim().min(3).max(5000),
  used_material: z.string().trim().max(2000),
  result: z.string().trim().max(2000),
  open_items: z.string().trim().max(2000),
});

export function selectReportOrder(
  orderId: string | undefined,
  availableOrders: readonly { id: string }[],
) {
  if (orderId === undefined) return { orderId: "", unavailable: false };
  if (!z.string().uuid().safeParse(orderId).success || !availableOrders.some((order) => order.id === orderId)) {
    return { orderId: "", unavailable: true };
  }
  return { orderId, unavailable: false };
}

export function matchesReportSearch(
  search: string,
  report: { work_performed: string | null; findings: string | null },
  order: { order_number: string; title: string } | null,
) {
  if (!search) return true;
  return [order?.order_number, order?.title, report.work_performed, report.findings]
    .filter((value): value is string => Boolean(value))
    .some((value) => value.toLocaleLowerCase("de-DE").includes(search));
}
