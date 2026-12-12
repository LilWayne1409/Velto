import { z } from "zod";

export const reminderSchema = z.object({
  title: z.string().trim().min(2).max(200),
  notes: z.string().trim().max(2000),
  date: z.iso.date(),
  time: z.iso.time({ precision: -1 }),
  order_id: z.string().uuid().or(z.literal("")),
});

export function parseReminderPage(value: string | string[] | undefined): number | null {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  const page = Number(value);
  return Number.isSafeInteger(page) && (page - 1) * 20 <= 2147483626 ? page : null;
}

export function isReminderMigrationMissing(error: { code?: string } | null) {
  return error?.code === "42P01" || error?.code === "PGRST205";
}
