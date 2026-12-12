import { z } from "zod";

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export const offlineOrderRequestSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().max(5000),
    customerName: z.string().trim().min(2).max(200),
    propertyAddress: z.string().trim().max(300),
    contactName: z.string().trim().max(150),
    contactPhone: z.string().trim().max(50),
    contactEmail: z.string().trim().email().max(254).or(z.literal("")),
    requestedDate: z.union([z.literal(""), z.string().refine(isCalendarDate)]),
    priority: z.enum(["low", "normal", "high", "urgent"]),
  })
  .strict();

export type OfflineOrderRequest = z.infer<typeof offlineOrderRequestSchema>;
