import { z } from "zod";

const optionalText = (limit: number) => z.string().trim().max(limit);
const optionalId = z.string().uuid().or(z.literal(""));

export const orderStatusSchema = z.enum(["new", "in_progress", "completed", "cancelled"]);

export const orderEditSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: optionalText(10000),
  customer_id: optionalId,
  property_id: optionalId,
  contact_name: optionalText(200),
  contact_phone: optionalText(100),
  contact_email: z.string().trim().max(254).refine(
    (value) => !value || z.email().safeParse(value).success,
    "Bitte eine gültige E-Mail-Adresse eingeben.",
  ),
  requested_date: z.iso.date().or(z.literal("")),
  requested_time: z.iso.time({ precision: -1 }).or(z.literal("")),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  agreed_price: z.string().trim().regex(/^(?:|(?:0|[1-9]\d{0,9})(?:[.,]\d{1,2})?)$/),
  employee_ids: z.array(z.string().uuid()).max(500).refine(
    (ids) => new Set(ids).size === ids.length,
  ),
}).superRefine((data, ctx) => {
  if (data.property_id && !data.customer_id) {
    ctx.addIssue({ code: "custom", path: ["property_id"], message: "Ein Einsatzort benötigt einen Kunden." });
  }
  if (data.requested_time && !data.requested_date) {
    ctx.addIssue({ code: "custom", path: ["requested_time"], message: "Für eine Uhrzeit bitte ein Datum auswählen." });
  }
});

export function mayEditOrder(role: string) {
  return role === "owner" || role === "admin";
}
