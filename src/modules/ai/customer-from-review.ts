import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

const optionalText = (max: number) => z.string().trim().max(max);

export const customerFromReviewSchema = z.object({
  customerId: z.string().uuid().nullable(),
  name: z.string().trim().min(2).max(200),
  contactName: optionalText(200),
  email: z.string().trim().email().max(254).or(z.literal("")),
  phone: optionalText(50),
  address: optionalText(300),
}).strict();

export type CustomerFromReview = z.infer<typeof customerFromReviewSchema>;

const savedCustomerSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  contact_name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
});

export class CustomerReviewError extends Error {
  readonly httpStatus: number;
  constructor(message: string, httpStatus: number) {
    super(message);
    this.name = "CustomerReviewError";
    this.httpStatus = httpStatus;
  }
}

export async function saveCustomerFromReview(
  client: SupabaseClient,
  organizationId: string,
  userId: string,
  input: CustomerFromReview,
) {
  if (input.email) {
    const escaped = input.email.replace(/[\\%_]/g, "\\$&");
    let duplicateQuery = client.from("customers").select("id")
      .eq("organization_id", organizationId).ilike("email", escaped).limit(1);
    if (input.customerId) duplicateQuery = duplicateQuery.neq("id", input.customerId);
    const { data: duplicates, error } = await duplicateQuery;
    if (error) {
      console.error("Could not check customer email", { code: error.code });
      throw new CustomerReviewError("Die E-Mail-Adresse konnte nicht auf vorhandene Kunden geprüft werden.", 503);
    }
    if (duplicates.length) {
      throw new CustomerReviewError("Diese E-Mail-Adresse ist bereits bei einem Kunden hinterlegt. Bitte prüfe die Kundenliste.", 409);
    }
  }
  const values = {
    name: input.name,
    contact_name: input.contactName || null,
    email: input.email || null,
    phone: input.phone || null,
    address: input.address || null,
  };
  const query = input.customerId
    ? client.from("customers").update(values)
        .eq("id", input.customerId).eq("organization_id", organizationId).eq("is_archived", false)
    : client.from("customers").insert({ ...values, organization_id: organizationId, created_by: userId });
  const { data, error } = await query.select("id,name,contact_name,email,phone,address").maybeSingle();
  if (error) {
    console.error("Could not save reviewed customer", { code: error.code });
    throw new CustomerReviewError("Die Kundendaten konnten nicht gespeichert werden.", 503);
  }
  if (!data) {
    throw new CustomerReviewError("Der Kunde ist nicht mehr aktiv oder wurde nicht gefunden.", 409);
  }
  const saved = savedCustomerSchema.safeParse(data);
  if (!saved.success || (input.customerId && saved.data.id !== input.customerId)) {
    throw new CustomerReviewError("Die gespeicherten Kundendaten konnten nicht bestätigt werden. Bitte lade die Seite neu.", 503);
  }
  return {
    id: saved.data.id,
    name: saved.data.name,
    contactName: saved.data.contact_name,
    email: saved.data.email,
    phone: saved.data.phone,
    address: saved.data.address,
  };
}
