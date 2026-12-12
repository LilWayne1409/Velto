import { after } from "next/server";
import {
  createAdminClient,
  SupabaseAdminConfigurationError,
} from "@/lib/supabase/admin";
import {
  EmailAnalysisWorkflowError,
  runEmailAnalysis,
} from "./email-analysis-workflow";

export function scheduleAutomaticEmailAnalysis(
  organizationId: string,
  emailId: string,
) {
  after(async () => {
    try {
      const result = await runEmailAnalysis(createAdminClient(), {
        organizationId,
        emailId,
        userId: null,
        trigger: "automatic",
      });
      if (result.status === "failed") {
        console.warn("Automatic email analysis failed", {
          organizationId,
          emailId,
        });
      }
    } catch (error) {
      console.error("Automatic email analysis could not run", {
        errorClass: error instanceof SupabaseAdminConfigurationError
          ? "SupabaseAdminConfigurationError"
          : error instanceof EmailAnalysisWorkflowError
            ? "EmailAnalysisWorkflowError"
            : "UnexpectedError",
        status: error instanceof EmailAnalysisWorkflowError ? error.httpStatus : 503,
        cause: error instanceof SupabaseAdminConfigurationError
          ? "service_role_key_missing"
          : error instanceof EmailAnalysisWorkflowError
            ? "workflow_error"
            : "unexpected_analysis_error",
      });
    }
  });
}
