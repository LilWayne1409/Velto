import { z } from "zod";

export const orderCreateSchema = z.object({
  title: z.string().trim().min(3),
  description: z.string().trim().optional(),
  customer_id: z.string().uuid(),
  property_id: z.string().uuid().or(z.literal("")),
  requested_date: z.iso.date().or(z.literal("")),
  priority: z.enum(["low", "normal", "high", "urgent"]),
});
