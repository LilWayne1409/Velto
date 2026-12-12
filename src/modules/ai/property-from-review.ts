import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

export const propertyFromReviewSchema = z.object({
  propertyId: z.string().uuid().nullable(),
  customerId: z.string().uuid(),
  name: z.string().trim().min(2).max(200),
  address: z.string().trim().max(300),
}).strict();

export type PropertyFromReview = z.infer<typeof propertyFromReviewSchema>;

const savedPropertySchema = z.object({
  id: z.string().uuid(),
  customer_id: z.string().uuid(),
  name: z.string(),
  address: z.string().nullable(),
});

export class PropertyReviewError extends Error {
  readonly httpStatus: number;
  constructor(message: string, httpStatus: number) {
    super(message);
    this.name = "PropertyReviewError";
    this.httpStatus = httpStatus;
  }
}

export async function savePropertyFromReview(
  client: SupabaseClient,
  organizationId: string,
  userId: string,
  input: PropertyFromReview,
) {
  const { data: customer, error: customerError } = await client.from("customers")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("id", input.customerId)
    .eq("is_archived", false)
    .maybeSingle();
  if (customerError) {
    console.error("Could not validate property customer", { code: customerError.code });
    throw new PropertyReviewError("Der Kunde konnte nicht geprüft werden.", 503);
  }
  if (!customer) {
    throw new PropertyReviewError("Der Kunde ist nicht mehr aktiv oder gehört nicht zu diesem Unternehmen.", 409);
  }
  const values = { name: input.name, address: input.address || null };
  const query = input.propertyId
    ? client.from("properties").update(values)
        .eq("id", input.propertyId)
        .eq("organization_id", organizationId)
        .eq("customer_id", input.customerId)
        .eq("is_archived", false)
    : client.from("properties").insert({
        ...values,
        organization_id: organizationId,
        customer_id: input.customerId,
        created_by: userId,
      });
  const { data, error } = await query.select("id,customer_id,name,address").maybeSingle();
  if (error) {
    console.error("Could not save reviewed property", { code: error.code });
    if (error.code === "23503") {
      throw new PropertyReviewError("Kunde oder Einsatzort wurde geändert. Bitte lade die Seite neu.", 409);
    }
    throw new PropertyReviewError("Der Einsatzort konnte nicht gespeichert werden.", 503);
  }
  if (!data) {
    throw new PropertyReviewError("Der Einsatzort ist nicht mehr aktiv oder gehört nicht zum ausgewählten Kunden.", 409);
  }
  const saved = savedPropertySchema.safeParse(data);
  if (!saved.success || saved.data.customer_id !== input.customerId ||
      (input.propertyId && saved.data.id !== input.propertyId)) {
    throw new PropertyReviewError("Der gespeicherte Einsatzort konnte nicht bestätigt werden. Bitte lade die Seite neu.", 503);
  }
  return {
    id: saved.data.id,
    customerId: saved.data.customer_id,
    name: saved.data.name,
    address: saved.data.address,
  };
}
