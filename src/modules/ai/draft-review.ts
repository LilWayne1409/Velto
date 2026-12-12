import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

export const reviewedAnalysisSchema = z.object({
  ai_run_id: z.string().uuid(),
  classification: z.enum(["new_order", "reply", "customer_question", "invoice", "advertisement", "other"]),
  customerName: optionalText(200),
  contactName: optionalText(200),
  customerPhone: optionalText(50),
  customerAddress: optionalText(300),
  objectName: optionalText(200),
  objectAddress: optionalText(300),
}).strict();

export const draftReviewSchema = z.object({
  draftId: z.string().uuid(),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(1).max(10000),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  missingInformation: z.array(z.string().trim().min(1).max(200)).max(20),
  reviewed: reviewedAnalysisSchema,
}).strict();

export type DraftReview = z.infer<typeof draftReviewSchema>;

export class DraftReviewError extends Error {
  readonly httpStatus: number;

  constructor(message: string, httpStatus: number) {
    super(message);
    this.name = "DraftReviewError";
    this.httpStatus = httpStatus;
  }
}

export async function saveDraftReview(client: SupabaseClient, organizationId: string, review: DraftReview) {
  const { data, error } = await client.rpc("save_email_analysis_review", {
    org_uuid: organizationId,
    draft_uuid: review.draftId,
    run_uuid: review.reviewed.ai_run_id,
    review_title: review.title,
    review_description: review.description,
    review_priority: review.priority,
    review_missing_information: review.missingInformation,
    reviewed: review.reviewed,
  });
  if (error) {
    console.error("Could not save email analysis review", { code: error.code });
    if (error.code === "P0001") throw new DraftReviewError("Der Entwurf ist nicht mehr offen oder wurde erneut analysiert. Bitte lade die Seite neu.", 409);
    if (error.code === "42883" || error.code === "PGRST202") throw new DraftReviewError("Die Korrekturfunktion ist noch nicht eingerichtet. Migration 023 muss zuerst geprüft und ausgeführt werden.", 503);
    if (error.code === "22023") throw new DraftReviewError("Die Korrekturen enthalten ungültige Angaben.", 400);
    throw new DraftReviewError("Die Korrekturen konnten nicht gespeichert werden.", 503);
  }
  if (typeof data !== "string") throw new DraftReviewError("Die gespeicherten Korrekturen konnten nicht bestätigt werden.", 503);
  return data;
}
