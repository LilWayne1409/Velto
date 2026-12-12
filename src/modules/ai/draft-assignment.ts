import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const assignmentResultSchema = z.object({
  emailId: z.string().uuid(),
  customerId: z.string().uuid().nullable(),
  customerName: z.string().nullable(),
  propertyId: z.string().uuid().nullable(),
  propertyName: z.string().nullable(),
});

export class DraftAssignmentError extends Error {
  readonly httpStatus: number;

  constructor(message: string, httpStatus: number) {
    super(message);
    this.name = "DraftAssignmentError";
    this.httpStatus = httpStatus;
  }
}

export async function saveDraftAssignment(
  client: SupabaseClient,
  organizationId: string,
  { draftId, customerId, propertyId }: {
    draftId: string;
    customerId: string | null;
    propertyId: string | null;
  },
) {
  if (propertyId && !customerId) {
    throw new DraftAssignmentError("Ein Einsatzort kann nur zusammen mit einem Kunden zugeordnet werden.", 400);
  }

  const { data: draft, error } = await client.rpc("assign_email_review", {
    org_uuid: organizationId,
    draft_uuid: draftId,
    customer_uuid: customerId,
    property_uuid: propertyId,
  });
  if (error) {
    console.error("Could not save AI draft assignment", { code: error.code });
    if (error.code === "PGRST202" || error.code === "42883") {
      throw new DraftAssignmentError("Die Zuordnung ist noch nicht eingerichtet. Migration 023 muss zuerst geprüft und ausgeführt werden.", 503);
    }
    if (error.code === "P0001") {
      throw new DraftAssignmentError(
        error.message === "Die E-Mail ist bereits einem Auftrag eines anderen Kunden zugeordnet"
          ? error.message
          : "Der Entwurf ist nicht mehr offen oder wurde nicht gefunden.",
        409,
      );
    }
    if (error.code === "22023") {
      throw new DraftAssignmentError("Kunde oder Einsatzort ist nicht aktiv oder gehört nicht zur Auswahl. Bitte lade die Seite neu.", 400);
    }
    throw new DraftAssignmentError(
      error.code === "23503"
        ? "Kunde oder Einsatzort wurde geändert. Bitte lade die Seite neu."
        : "Die Zuordnung konnte nicht gespeichert werden.",
      error.code === "23503" ? 409 : 503,
    );
  }
  const parsed = assignmentResultSchema.safeParse(draft);
  if (!parsed.success || parsed.data.customerId !== customerId || parsed.data.propertyId !== propertyId) {
    throw new DraftAssignmentError("Die gespeicherte Zuordnung stimmt nicht mit der Auswahl überein. Bitte lade die Seite neu.", 409);
  }

  return parsed.data;
}
