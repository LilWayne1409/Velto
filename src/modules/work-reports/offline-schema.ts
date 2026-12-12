import { z } from "zod";

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export const offlineWorkReportSchema = z
  .object({
    id: z.string().uuid(),
    orderNumber: z.string().trim().min(1).max(80),
    reportDate: z.string().refine(isCalendarDate),
    workPerformed: z.string().trim().min(3).max(5000),
    usedMaterial: z.string().trim().max(2000),
    result: z.string().trim().max(2000),
    openItems: z.string().trim().max(2000),
  })
  .strict();

export type OfflineWorkReport = z.infer<typeof offlineWorkReportSchema>;
