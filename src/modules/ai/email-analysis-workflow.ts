import { createHash } from "node:crypto";
import { emailBodyForAnalysis } from "./email-body.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  analyzeWithExternalProvider,
  InvalidExternalAnalysisError,
} from "./external-analysis.ts";
import {
  evaluateAutoCreateEligibility,
} from "./approval-policy.ts";
import {
  canProcessExternalEmail,
  canReanalyzeDraft,
} from "./email-analysis-policy.ts";
import type { EmailAnalysis, EmailAnalysisInput } from "./email-analysis-schema.ts";
import {
  ExternalAiProviderError,
  ExternalAiResponseError,
  ExternalAiConfigurationError,
  getOpenAiCompatibleProviderConfig,
  OpenAiCompatibleEmailAnalysisProvider,
} from "./providers/openai-compatible.ts";

type WorkflowTrigger = "manual" | "automatic";
const promptVersion = "openrouter-schema-v4";

export class EmailAnalysisWorkflowError extends Error {
  readonly httpStatus: number;

  constructor(message: string, httpStatus: number) {
    super(message);
    this.name = "EmailAnalysisWorkflowError";
    this.httpStatus = httpStatus;
  }
}

function logDatabaseError(stage: string, code?: string, upstreamStatus?: number) {
  const safeCode = code && /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(code) ? code : "unknown";
  console.error(
    `Email analysis database error: stage=${stage} code=${safeCode} upstreamStatus=${upstreamStatus ?? "unknown"}`,
  );
}

function normalized(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("de-DE").trim();
}

function normalizedAddress(value: string) {
  return normalized(value).replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
}

function inputHash(input: EmailAnalysisInput) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        subject: input.subject,
        sender: input.sender,
        body: input.body,
        isReply: input.isReply,
      }),
    )
    .digest("hex");
}

async function updateJob(
  client: SupabaseClient,
  organizationId: string,
  emailId: string,
  values: Record<string, unknown>,
) {
  const { error } = await client
    .from("email_ai_jobs")
    .update(values)
    .eq("organization_id", organizationId)
    .eq("email_id", emailId)
    .eq("status", "processing");
  if (error) {
    logDatabaseError("job_update_failed", error.code);
    throw new EmailAnalysisWorkflowError(
      "Der Status der E-Mail-Analyse konnte nicht gespeichert werden.",
      503,
    );
  }
}

async function markEmailFailed(
  client: SupabaseClient,
  organizationId: string,
  emailId: string,
  failureMessage: string,
) {
  const { error } = await client
    .from("emails")
    .update({
      processing_status: "failed",
      processing_error: failureMessage,
    })
    .eq("id", emailId)
    .eq("organization_id", organizationId);
  if (error) {
    logDatabaseError("email_failure_update_failed", error.code);
  }
}

async function markAnalysisFailed(
  client: SupabaseClient,
  organizationId: string,
  emailId: string,
  userId: string | null,
  input: EmailAnalysisInput,
  failureCode: string,
) {
  const { error: runError } = await client.from("ai_runs").insert({
    organization_id: organizationId,
    email_id: emailId,
    provider_id: "openrouter",
    model: process.env.AI_PROVIDER_MODEL?.trim() || "unconfigured",
    prompt_version: promptVersion,
    input_sha256: inputHash(input),
    status: "failed",
    validation_error: failureCode,
    created_by: userId,
  });
  if (runError) {
    logDatabaseError("failed_run_insert_failed", runError.code);
  }

  const { error: emailError } = await client
    .from("emails")
    .update({
      processing_status: "failed",
      processing_error: failureCode,
    })
    .eq("id", emailId)
    .eq("organization_id", organizationId);
  if (emailError) {
    logDatabaseError("email_failure_update_failed", emailError.code);
  }

  await updateJob(client, organizationId, emailId, {
    status: "failed",
    failure_code: failureCode,
    updated_at: new Date().toISOString(),
  });
}

function addMissingInformation(
  analysis: EmailAnalysis,
  customerId: string | null,
  propertyId: string | null,
) {
  if (analysis.classification !== "new_order") return analysis;

  const missingInformation = [...analysis.missing_information];
  if (
    !customerId &&
    missingInformation.length < 20 &&
    !missingInformation.includes("Kunde muss geprüft und zugeordnet werden")
  ) {
    missingInformation.push("Kunde muss geprüft und zugeordnet werden");
  }
  if (
    !propertyId &&
    missingInformation.length < 20 &&
    !missingInformation.includes("Objekt muss geprüft und zugeordnet werden")
  ) {
    missingInformation.push("Objekt muss geprüft und zugeordnet werden");
  }
  return { ...analysis, missing_information: missingInformation };
}

export async function runEmailAnalysis(
  client: SupabaseClient,
  {
    organizationId,
    emailId,
    userId,
    trigger,
    replaceRejectedDraft = false,
  }: {
    organizationId: string;
    emailId: string;
    userId: string | null;
    trigger: WorkflowTrigger;
    replaceRejectedDraft?: boolean;
  },
) {
  const { data: organization, error: organizationError, status: organizationStatus } = await client
    .from("organizations")
    .select("external_ai_processing_consent")
    .eq("id", organizationId)
    .maybeSingle();

  if (organizationError) {
    logDatabaseError("consent_lookup_failed", organizationError.code, organizationStatus);
    throw new EmailAnalysisWorkflowError(
      organizationError.code === "42501"
        ? "Die Datenbank verweigert dem Server den Zugriff auf die KI-Freigabe. Prüfe die Service-Role-Berechtigung."
        : "Die KI-Freigabe des Unternehmens konnte nicht geprüft werden. Prüfe Datenbankverbindung und Migrationen.",
      503,
    );
  }
  if (!organization) {
    throw new EmailAnalysisWorkflowError("Unternehmen nicht gefunden.", 404);
  }
  if (
    !canProcessExternalEmail({
      organizationConsent: organization.external_ai_processing_consent,
    })
  ) {
    if (trigger === "automatic") return { status: "skipped" as const, reason: "consent_disabled" as const };
    throw new EmailAnalysisWorkflowError(
      "OpenRouter ist für dieses Unternehmen nicht freigegeben. Ein Owner muss die Verarbeitung zuerst in den Einstellungen aktivieren.",
      403,
    );
  }

  const { data: email, error: emailError, status: emailStatus } = await client
    .from("emails")
    .select("id,organization_id,from_address,subject,text_body,html_body,classification,customer_id,order_id")
    .eq("id", emailId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (emailError) {
    logDatabaseError("email_lookup_failed", emailError.code, emailStatus);
    if (trigger === "automatic") {
      await markEmailFailed(
        client,
        organizationId,
        emailId,
        "Die automatische KI-Analyse konnte die E-Mail nicht laden. Bitte erneut versuchen.",
      );
    }
    throw new EmailAnalysisWorkflowError(
      emailError.code === "42501"
        ? "Die Datenbank verweigert dem Server den Zugriff auf die E-Mail (42501). Bitte die serverseitigen Leserechte prüfen."
        : "E-Mail konnte nicht für die Analyse geladen werden.",
      503,
    );
  }
  if (!email) {
    throw new EmailAnalysisWorkflowError("E-Mail nicht gefunden.", 404);
  }

  const { data: existingDraft, error: existingDraftError } = await client
    .from("order_drafts")
    .select("id,status,created_order_id")
    .eq("organization_id", organizationId)
    .eq("email_id", emailId)
    .maybeSingle();
  if (existingDraftError) {
    logDatabaseError("draft_lookup_failed", existingDraftError.code);
    throw new EmailAnalysisWorkflowError(
      "Der KI-Prüfworkflow konnte nicht geladen werden. Prüfe Migration 006.",
      503,
    );
  }
  if (trigger === "automatic" && existingDraft) {
    return { status: "skipped" as const, reason: "existing_draft" as const };
  }
  if (existingDraft?.status === "created") {
    throw new EmailAnalysisWorkflowError(
      "Aus dieser E-Mail wurde bereits ein Auftrag erstellt.",
      409,
    );
  }
  if (
    trigger === "manual" &&
    existingDraft &&
    !canReanalyzeDraft(existingDraft.status, replaceRejectedDraft)
  ) {
    throw new EmailAnalysisWorkflowError(
      existingDraft.status === "rejected"
        ? "Eine erneute Analyse muss ausdrücklich bestätigt werden."
        : "Lehne den offenen Entwurf zuerst ab, bevor du eine neue Analyse startest.",
      409,
    );
  }

  const { data: claimed, error: claimError } = await client.rpc(
    "claim_email_ai_job",
    {
      job_organization_id: organizationId,
      job_email_id: emailId,
      allow_reanalysis: trigger === "manual",
    },
  );
  if (claimError) {
    logDatabaseError("job_claim_failed", claimError.code);
    throw new EmailAnalysisWorkflowError(
      "Die Analyse konnte nicht gestartet werden. Prüfe Migration 018.",
      503,
    );
  }
  if (!claimed) {
    if (trigger === "automatic") return { status: "busy" as const };
    throw new EmailAnalysisWorkflowError(
      "Für diese E-Mail läuft bereits eine Analyse.",
      409,
    );
  }

  const input: EmailAnalysisInput = {
    subject: email.subject,
    sender: email.from_address,
    body: emailBodyForAnalysis(email.text_body, email.html_body),
    isReply: email.classification === "reply" || email.order_id !== null,
    customers: [],
    properties: [],
  };
  let provider: OpenAiCompatibleEmailAnalysisProvider;
  try {
    provider = new OpenAiCompatibleEmailAnalysisProvider(
      getOpenAiCompatibleProviderConfig(),
    );
  } catch (error) {
    console.error("OpenRouter configuration failed", {
      errorClass: error instanceof ExternalAiConfigurationError
        ? "ExternalAiConfigurationError"
        : "UnexpectedError",
      status: 503,
      cause: "provider_configuration_invalid",
    });
    await markAnalysisFailed(
      client,
      organizationId,
      emailId,
      userId,
      input,
      "OpenRouter ist nicht verfügbar oder nicht vollständig konfiguriert.",
    );
    if (trigger === "automatic") return { status: "failed" as const };
    throw new EmailAnalysisWorkflowError(
      "OpenRouter ist nicht verfügbar oder nicht vollständig konfiguriert.",
      503,
    );
  }

  const { data: latestOrganization, error: latestConsentError, status: latestConsentStatus } = await client
    .from("organizations")
    .select("external_ai_processing_consent")
    .eq("id", organizationId)
    .maybeSingle();
  if (latestConsentError) {
    logDatabaseError("consent_recheck_failed", latestConsentError.code, latestConsentStatus);
    await updateJob(client, organizationId, emailId, {
      status: "failed",
      failure_code: "consent_check_failed",
      updated_at: new Date().toISOString(),
    });
    throw new EmailAnalysisWorkflowError(
      "Die KI-Freigabe des Unternehmens konnte nicht erneut geprüft werden.",
      503,
    );
  }
  if (!latestOrganization?.external_ai_processing_consent) {
    await updateJob(client, organizationId, emailId, {
      status: "failed",
      failure_code: "organization_consent_revoked",
      updated_at: new Date().toISOString(),
    });
    if (trigger === "automatic") return { status: "skipped" as const, reason: "consent_disabled" as const };
    throw new EmailAnalysisWorkflowError(
      "Die Organisationsfreigabe wurde deaktiviert. Es wurden keine E-Mail-Inhalte an OpenRouter übertragen.",
      403,
    );
  }

  let analysis: EmailAnalysis;
  try {
    analysis = await analyzeWithExternalProvider(input, provider);
  } catch (error) {
    const failureCode = error instanceof InvalidExternalAnalysisError
      ? "Die OpenRouter-Analyse entspricht nicht dem erwarteten Format."
      : error instanceof ExternalAiResponseError
        ? error.message
        : error instanceof ExternalAiProviderError
          ? `${error.message} Bitte erneut versuchen.`
          : "Die OpenRouter-Analyse ist unerwartet fehlgeschlagen.";
    console.error("OpenRouter email analysis failed", {
      errorClass: error instanceof InvalidExternalAnalysisError
        ? "InvalidExternalAnalysisError"
        : error instanceof ExternalAiResponseError
          ? "ExternalAiResponseError"
          : error instanceof ExternalAiProviderError
            ? "ExternalAiProviderError"
            : "UnexpectedError",
      status: error instanceof ExternalAiProviderError ? error.status ?? null : null,
      cause: error instanceof InvalidExternalAnalysisError
        ? "model_schema_invalid"
        : error instanceof ExternalAiResponseError || error instanceof ExternalAiProviderError
          ? error.code
          : "unexpected_provider_error",
    });
    await markAnalysisFailed(
      client,
      organizationId,
      emailId,
      userId,
      input,
      failureCode,
    );
    if (trigger === "automatic") return { status: "failed" as const };
    throw new EmailAnalysisWorkflowError(
      `${failureCode} Es wurde keine lokale Ersatzanalyse verwendet.`,
      502,
    );
  }

  let matchedCustomer: {
    id: string;
    name: string;
    email: string | null;
  } | null = null;
  let senderCustomers: Array<{
    id: string;
    name: string;
    email: string | null;
  }> = [];
  if (email.customer_id) {
    const { data: linkedCustomer, error } = await client
      .from("customers")
      .select("id,name,email")
      .eq("id", email.customer_id)
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .maybeSingle();
    if (error) {
      logDatabaseError("customer_lookup_failed", error.code);
      await updateJob(client, organizationId, emailId, {
        status: "failed",
        failure_code: "customer_lookup_failed",
        updated_at: new Date().toISOString(),
      });
      await markEmailFailed(
        client,
        organizationId,
        emailId,
        "Der Kunde konnte nicht sicher zugeordnet werden.",
      );
      throw new EmailAnalysisWorkflowError(
        "Der Kunde konnte nicht sicher zugeordnet werden.",
        503,
      );
    }
    matchedCustomer = linkedCustomer;
    senderCustomers = linkedCustomer ? [linkedCustomer] : [];
  } else {
    const escapedSender = email.from_address.replace(/[\\%_]/g, "\\$&");
    const { data: foundCustomers, error } = await client
      .from("customers")
      .select("id,name,email")
      .eq("organization_id", organizationId)
      .ilike("email", escapedSender)
      .eq("is_archived", false)
      .limit(2);
    if (error) {
      logDatabaseError("customer_lookup_failed", error.code);
      await updateJob(client, organizationId, emailId, {
        status: "failed",
        failure_code: "customer_lookup_failed",
        updated_at: new Date().toISOString(),
      });
      await markEmailFailed(
        client,
        organizationId,
        emailId,
        "Kundendaten konnten nicht geladen werden.",
      );
      throw new EmailAnalysisWorkflowError(
        "Kundendaten konnten nicht geladen werden.",
        503,
      );
    }
    senderCustomers = foundCustomers;
    matchedCustomer = foundCustomers.length === 1 ? foundCustomers[0] : null;
  }

  let matchingProperties: Array<{
    id: string;
    customer_id: string;
    name: string;
    address: string | null;
  }> = [];
  let matchedProperty: (typeof matchingProperties)[number] | null = null;
  if (matchedCustomer) {
    const { data: properties, error } = await client
      .from("properties")
      .select("id,customer_id,name,address")
      .eq("organization_id", organizationId)
      .eq("customer_id", matchedCustomer.id)
      .eq("is_archived", false)
      .limit(500);
    if (error) {
      logDatabaseError("property_lookup_failed", error.code);
      await updateJob(client, organizationId, emailId, {
        status: "failed",
        failure_code: "property_lookup_failed",
        updated_at: new Date().toISOString(),
      });
      await markEmailFailed(
        client,
        organizationId,
        emailId,
        "Objektdaten konnten nicht geladen werden.",
      );
      throw new EmailAnalysisWorkflowError(
        "Objektdaten konnten nicht geladen werden.",
        503,
      );
    }

    matchingProperties = properties.filter((property) => {
      const exactName =
        analysis.object_name &&
        normalized(property.name) === normalized(analysis.object_name);
      const propertyAddress = property.address
        ? normalizedAddress(property.address)
        : "";
      const objectAddress = analysis.object_address
        ? normalizedAddress(analysis.object_address)
        : "";
      const addressMatch =
        propertyAddress &&
        objectAddress &&
        (propertyAddress.includes(objectAddress) ||
          objectAddress.includes(propertyAddress));
      return Boolean(exactName || addressMatch);
    });
    if (matchingProperties.length === 1) {
      matchedProperty = matchingProperties[0];
    }
  }

  analysis = addMissingInformation(
    analysis,
    matchedCustomer?.id ?? null,
    matchedProperty?.id ?? null,
  );
  const policy = evaluateAutoCreateEligibility({
    providerId: provider.id,
    analysis,
    matchedCustomerCount: matchedCustomer ? 1 : senderCustomers.length,
    matchedPropertyCount: matchingProperties.length,
    customerAndPropertyBelongTogether: Boolean(
      matchedCustomer &&
        matchedProperty &&
        matchedProperty.customer_id === matchedCustomer.id,
    ),
    isAlreadyLinkedToOrder: email.order_id !== null,
    autoCreateEnabled: false,
    confidenceThreshold: 1,
  });

  const { data: run, error: runError } = await client
    .from("ai_runs")
    .insert({
      organization_id: organizationId,
      email_id: emailId,
      provider_id: provider.id,
      model: provider.model,
      prompt_version: promptVersion,
      input_sha256: inputHash(input),
      status: "failed",
      validation_error: "analysis_incomplete",
      output_json: analysis,
      created_by: userId,
    })
    .select("id")
    .single();
  if (runError || !run) {
    logDatabaseError("analysis_insert_failed", runError?.code);
    await markEmailFailed(
      client,
      organizationId,
      emailId,
      "Die Analyse konnte nicht gespeichert werden.",
    );
    await updateJob(client, organizationId, emailId, {
      status: "failed",
      failure_code: "analysis_persistence_failed",
      updated_at: new Date().toISOString(),
    });
    throw new EmailAnalysisWorkflowError(
      "Die Analyse konnte nicht gespeichert werden.",
      503,
    );
  }

  const { error: emailUpdateError } = await client
    .from("emails")
    .update({
      classification: analysis.classification,
      ...(matchedCustomer ? { customer_id: matchedCustomer.id } : {}),
      processing_status:
        analysis.classification === "new_order" ? "needs_review" : "processed",
      processing_error: null,
    })
    .eq("id", emailId)
    .eq("organization_id", organizationId);
  if (emailUpdateError) {
    logDatabaseError("email_update_failed", emailUpdateError.code);
    await markEmailFailed(client, organizationId, emailId, "E-Mail-Status konnte nicht aktualisiert werden.");
    await updateJob(client, organizationId, emailId, {
      status: "failed",
      failure_code: "email_update_failed",
      updated_at: new Date().toISOString(),
    });
    throw new EmailAnalysisWorkflowError("E-Mail-Status konnte nicht aktualisiert werden.", 503);
  }

  const { error: completeRunError } = await client
    .from("ai_runs")
    .update({ status: "completed", validation_error: null })
    .eq("id", run.id)
    .eq("organization_id", organizationId)
    .eq("email_id", emailId);
  if (completeRunError) {
    logDatabaseError("analysis_completion_failed", completeRunError.code);
    await markEmailFailed(client, organizationId, emailId, "Die Analyse konnte nicht abgeschlossen werden.");
    await updateJob(client, organizationId, emailId, {
      status: "failed",
      failure_code: "analysis_completion_failed",
      updated_at: new Date().toISOString(),
    });
    throw new EmailAnalysisWorkflowError("Die Analyse konnte nicht abgeschlossen werden.", 503);
  }

  const draftValues = {
    organization_id: organizationId,
    email_id: emailId,
    ai_run_id: run.id,
    customer_id: matchedCustomer?.id ?? null,
    property_id: matchedProperty?.id ?? null,
    title: analysis.title,
    description: analysis.description,
    priority: analysis.priority,
    missing_information: analysis.missing_information,
    confidence: analysis.confidence,
    auto_create_eligible: policy.eligible,
    policy_checks: policy.checks,
    status: "pending_review",
    approved_by: null,
    approved_at: null,
    rejected_by: null,
    rejected_at: null,
    created_order_id: null,
  };

  const draftQuery = existingDraft
    ? client
        .from("order_drafts")
        .update(draftValues)
        .eq("id", existingDraft.id)
        .eq("organization_id", organizationId)
    : client.from("order_drafts").insert(draftValues);
  const { data: draft, error: draftError } = await draftQuery
    .select("id")
    .single();
  if (draftError || !draft) {
    logDatabaseError("draft_persistence_failed", draftError?.code);
    const { error: invalidateError } = await client
      .from("ai_runs")
      .update({ status: "failed", validation_error: "draft_persistence_failed" })
      .eq("id", run.id)
      .eq("organization_id", organizationId)
      .eq("email_id", emailId);
    if (invalidateError) logDatabaseError("analysis_invalidation_failed", invalidateError.code);
    await markEmailFailed(
      client,
      organizationId,
      emailId,
      "Auftragsentwurf konnte nicht gespeichert werden.",
    );
    await updateJob(client, organizationId, emailId, {
      status: "failed",
      failure_code: "draft_persistence_failed",
      updated_at: new Date().toISOString(),
    });
    throw new EmailAnalysisWorkflowError(
      "Auftragsentwurf konnte nicht gespeichert werden.",
      503,
    );
  }

  await updateJob(client, organizationId, emailId, {
    status: "completed",
    failure_code: null,
    completed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  return {
    status: "completed" as const,
    aiRunId: run.id,
    replyDraft: analysis.reply_draft,
    draft: {
      id: draft.id,
      aiRunId: run.id,
      status: "pending_review",
      title: draftValues.title,
      description: draftValues.description,
      priority: draftValues.priority,
      originalPriority: analysis.priority,
      priorityReason: analysis.priority_reason,
      priorityUncertain: analysis.priority_uncertain,
      confidence: draftValues.confidence,
      missingInformation: draftValues.missing_information,
      customerId: draftValues.customer_id,
      customerName: matchedCustomer?.name ?? null,
      propertyId: draftValues.property_id,
      propertyName: matchedProperty?.name ?? null,
      propertyAddress: matchedProperty?.address ?? null,
      autoCreateEligible: policy.eligible,
      classification: analysis.classification,
      providerId: provider.id,
      suggestions: {
        customerName: analysis.customer_name,
        customerEmail: analysis.customer_email ?? email.from_address,
        contactName: analysis.contact_name,
        customerPhone: analysis.customer_phone,
        customerAddress: analysis.customer_address,
        objectName: analysis.object_name,
        objectAddress: analysis.object_address,
      },
    },
  };
}
