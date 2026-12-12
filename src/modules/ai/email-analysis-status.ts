import type { SupabaseClient } from "@supabase/supabase-js";

export type EmailAnalysisStatus = "queued" | "processing" | "completed" | "failed";

export async function prepareEmailAnalysis(
  client: SupabaseClient,
  {
    organizationId,
    emailId,
    hasDraft,
    emailFailed,
    canAnalyze,
  }: {
    organizationId: string;
    emailId: string;
    hasDraft: boolean;
    emailFailed: boolean;
    canAnalyze: boolean;
  },
  schedule: (organizationId: string, emailId: string) => void,
): Promise<EmailAnalysisStatus> {
  const loadJob = () => client.from("email_ai_jobs")
    .select("status")
    .eq("organization_id", organizationId)
    .eq("email_id", emailId)
    .maybeSingle();

  let { data: job, error } = await loadJob();
  if (error) {
    console.error("Could not load email analysis job", { code: error.code });
    throw new Error("Der Status der automatischen Analyse konnte nicht geladen werden.");
  }
  if (!job && !hasDraft && !emailFailed) {
    const result = await client.from("email_ai_jobs")
      .upsert(
        { organization_id: organizationId, email_id: emailId },
        { onConflict: "organization_id,email_id", ignoreDuplicates: true },
      );
    if (result.error) {
      console.error("Could not enqueue email analysis", { code: result.error.code });
      throw new Error("Die automatische Analyse konnte nicht vorgemerkt werden.");
    }
    ({ data: job, error } = await loadJob());
    if (error || !job) {
      console.error("Could not confirm email analysis job", { code: error?.code ?? "missing" });
      throw new Error("Die automatische Analyse konnte nicht bestätigt werden.");
    }
  }
  if (!job) return hasDraft ? "completed" : "failed";
  if (!["queued", "processing", "completed", "failed"].includes(job.status)) {
    throw new Error("Der Status der automatischen Analyse ist ungültig.");
  }
  const status: EmailAnalysisStatus = job.status;
  if (status === "queued" && !hasDraft && !emailFailed && canAnalyze) {
    schedule(organizationId, emailId);
  }
  return emailFailed && status === "queued" ? "failed" : status;
}
