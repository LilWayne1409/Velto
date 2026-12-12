import type { SupabaseClient } from "@supabase/supabase-js";
import { runEmailAnalysis } from "./email-analysis-workflow.ts";

type QueuedJob = {
  organization_id: string;
  email_id: string;
  status: "queued" | "processing";
  started_at: string | null;
};

export async function processQueuedEmailAnalyses(
  client: SupabaseClient,
  run: typeof runEmailAnalysis = runEmailAnalysis,
  now: Date = new Date(),
) {
  const staleBefore = new Date(now.getTime() - 5 * 60_000).toISOString();
  const { data: jobs, error } = await client
    .from("email_ai_jobs")
    .select("organization_id,email_id,status,started_at")
    .or(`status.eq.queued,and(status.eq.processing,started_at.lt.${staleBefore})`)
    .order("updated_at")
    .limit(20);
  if (error) {
    console.error("Could not load queued email analyses", { code: error.code });
    throw new Error("Die KI-Analysewarteschlange konnte nicht geladen werden.");
  }

  for (const job of jobs as QueuedJob[]) {
    try {
      const result = await run(client, {
        organizationId: job.organization_id,
        emailId: job.email_id,
        userId: null,
        trigger: "automatic",
      });
      if (result.status === "skipped") {
        let query = client.from("email_ai_jobs")
          .update({
            status: result.reason === "existing_draft" ? "completed" : "failed",
            failure_code: result.reason === "existing_draft" ? null : "organization_consent_revoked",
            completed_at: result.reason === "existing_draft" ? new Date().toISOString() : null,
            updated_at: new Date().toISOString(),
          })
          .eq("organization_id", job.organization_id)
          .eq("email_id", job.email_id)
          .eq("status", job.status);
        if (job.status === "processing" && job.started_at) {
          query = query.eq("started_at", job.started_at);
        }
        const { error: updateError } = await query;
        if (updateError) {
          console.error("Could not mark skipped email analysis", { code: updateError.code });
        }
      }
    } catch (error) {
      console.error("Queued email analysis failed", {
        errorClass: error instanceof Error ? error.name : "UnknownError",
      });
    }
  }
}
