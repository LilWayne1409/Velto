import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

export const replyApprovalSchema = z.object({
  replyDraftId: z.string().uuid(),
  expectedBody: z.string().min(1).max(5000),
}).strict();

export class ReplyApprovalError extends Error {
  readonly httpStatus: number;

  constructor(message: string, httpStatus: number) {
    super(message);
    this.name = "ReplyApprovalError";
    this.httpStatus = httpStatus;
  }
}

export async function approveReviewedReply(
  client: SupabaseClient,
  approval: z.infer<typeof replyApprovalSchema>,
) {
  const { data, error } = await client.rpc("approve_email_reply_checked", {
    p_reply_id: approval.replyDraftId,
    p_expected_body: approval.expectedBody,
  });
  if (error) {
    console.error("Could not approve email reply", { code: error.code });
    if (error.code === "P0001") {
      throw new ReplyApprovalError("Der Antwortentwurf wurde geändert oder ist nicht mehr offen. Bitte lade die Seite neu und prüfe den Text erneut.", 409);
    }
    if (error.code === "42501") {
      throw new ReplyApprovalError("Keine Berechtigung für diese Freigabe.", 403);
    }
    if (error.code === "PGRST202" || error.code === "42883") {
      throw new ReplyApprovalError("Die sichere Antwortfreigabe ist noch nicht eingerichtet. Migration 024 muss zuerst geprüft und ausgeführt werden.", 503);
    }
    throw new ReplyApprovalError("Antwortentwurf konnte nicht freigegeben werden.", 503);
  }
  if (data !== "approved") {
    throw new ReplyApprovalError("Die Antwortfreigabe konnte nicht bestätigt werden.", 503);
  }
}
