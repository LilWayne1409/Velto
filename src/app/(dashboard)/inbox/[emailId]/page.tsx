import { notFound } from "next/navigation";
import { Paperclip } from "lucide-react";
import { requireOrganization } from "@/lib/auth";
import { getOrganizationTimezone } from "@/lib/region";
import { formatDate } from "@/lib/format";
import { EmailAnalysisReview, type CustomerReviewView, type OrderDraftView, type PropertyReviewView } from "@/components/ai/email-analysis-review";
import { emailAnalysisSchema } from "@/modules/ai/email-analysis-schema";
import { isExternalAiConfigured } from "@/modules/ai/providers/openai-compatible";
import { createAdminClient } from "@/lib/supabase/admin";
import { scheduleAutomaticEmailAnalysis } from "@/modules/ai/automatic-email-analysis";
import { prepareEmailAnalysis, type EmailAnalysisStatus } from "@/modules/ai/email-analysis-status";
import { reviewedAnalysisSchema } from "@/modules/ai/draft-review";
import { attachmentSecurityStatus } from "@/modules/email/attachment-status";
import { EmailStatusBadge } from "@/components/email/email-badges";
import { isMicrosoftMailboxConfigured } from "@/modules/email/microsoft-mailbox-security";

const classificationLabels: Record<string, string> = {
  new_order: "Neuer Auftrag",
  reply: "Antwort auf Vorgang",
  customer_question: "Kundenrückfrage",
  invoice: "Rechnung",
  advertisement: "Werbung",
  other: "Sonstige",
};

export default async function EmailDetailPage({
  params,
}: {
  params: Promise<{ emailId: string }>;
}) {
  const { emailId } = await params;
  const { supabase, organizationId, role } = await requireOrganization();
  const timezone = await getOrganizationTimezone(supabase, organizationId);
  const { data: email, error } = await supabase
    .from("emails")
    .select(
      "id,provider,mailbox_id,from_address,to_addresses,cc_addresses,subject,text_body,received_at,processing_status,processing_error,classification,email_attachments!email_attachments_organization_email_fkey(id,filename,mime_type,byte_size,scan_status)",
    )
    .eq("id", emailId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("Failed to load email details", { code: error.code });
    throw new Error(
      "Die E-Mail konnte nicht geladen werden. Prüfe, ob Migration 004 ausgeführt wurde.",
    );
  }
  if (!email) notFound();

  let initialDraft: OrderDraftView | null = null;
  let initialReplyDraft: string | null = null;
  let initialReplyDraftId: string | null = null;
  let initialReplyDraftStatus: "draft" | "approved" | null = null;
  let initialReplyAiRunId: string | null = null;
  let assignmentCustomers: CustomerReviewView[] = [];
  let assignmentProperties: PropertyReviewView[] = [];
  const externalAnalysisEnabled = isExternalAiConfigured();
  const canReviewAi = ["owner", "admin"].includes(role);
  let organizationExternalAiConsent = false;
  let analysisStatus: EmailAnalysisStatus | null = null;
  let analysisStatusError: string | null = null;
  let reviewEditingError: string | null = null;
  let deliveryStatus: "sending" | "accepted" | "failed" | "uncertain" | null = null;
  let deliveryError: string | null = null;
  let replyMailboxes: Array<{ id: string; email: string }> = [];

  if (canReviewAi) {
    if (email.provider === "microsoft_graph" && !email.mailbox_id && isMicrosoftMailboxConfigured()) {
      const { data: mailboxRows, error: mailboxError } = await createAdminClient()
        .from("email_mailboxes")
        .select("id,mailbox_email")
        .eq("organization_id", organizationId)
        .eq("provider", "microsoft_graph")
        .is("disconnected_at", null)
        .order("mailbox_email");
      if (mailboxError) {
        console.error("Could not load reply mailboxes", { code: mailboxError.code });
        deliveryError = "Die Versandpostfächer konnten nicht geladen werden.";
      } else {
        replyMailboxes = (mailboxRows ?? []).map((mailbox) => ({ id: mailbox.id, email: mailbox.mailbox_email }));
      }
    }
    const { data: organization, error: consentError } = await supabase
      .from("organizations")
      .select("external_ai_processing_consent")
      .eq("id", organizationId)
      .maybeSingle();
    if (consentError) {
      console.error("Could not load organization AI consent", {
        code: consentError.code,
      });
      throw new Error(
        "Die Organisationsfreigabe für KI konnte nicht geladen werden. Prüfe Migration 018_external_ai_consent_and_jobs.sql.",
      );
    }
    organizationExternalAiConsent =
      organization?.external_ai_processing_consent ?? false;

    const [customersResult, propertiesResult] = await Promise.all([
      supabase
        .from("customers")
        .select("id,name,contact_name,email,phone,address")
        .eq("organization_id", organizationId)
        .eq("is_archived", false)
        .order("name"),
      supabase
        .from("properties")
        .select("id,name,customer_id,address")
        .eq("organization_id", organizationId)
        .eq("is_archived", false)
        .order("name"),
    ]);

    if (customersResult.error || propertiesResult.error) {
      console.error("Failed to load AI review assignment options", {
        code: customersResult.error?.code ?? propertiesResult.error?.code,
      });
      throw new Error("Kunden und Einsatzorte für die Prüfung konnten nicht geladen werden.");
    }

    assignmentCustomers = customersResult.data.map((customer) => ({
      id: customer.id,
      name: customer.name,
      contactName: customer.contact_name,
      email: customer.email,
      phone: customer.phone,
      address: customer.address,
    }));
    assignmentProperties = propertiesResult.data.map((property) => ({
      id: property.id,
      customerId: property.customer_id,
      name: property.name,
      address: property.address,
    }));

    const { data: savedDraft, error: draftError } = await supabase
      .from("order_drafts")
      .select(
        "id,ai_run_id,status,title,description,priority,confidence,missing_information,customer_id,property_id,auto_create_eligible,created_order_id",
      )
      .eq("organization_id", organizationId)
      .eq("email_id", email.id)
      .maybeSingle();

    if (draftError) {
      console.error("Failed to load email analysis draft", {
        code: draftError.code,
      });
      throw new Error(
        "Der KI-Prüfworkflow konnte nicht geladen werden. Führe zuerst Migration 006_ai_review_workflow.sql aus.",
      );
    }

    if (savedDraft) {
      const [runResult, customerResult, propertyResult, replyResult, reviewResult] = await Promise.all([
        supabase
          .from("ai_runs")
          .select("provider_id,output_json")
          .eq("id", savedDraft.ai_run_id)
          .eq("organization_id", organizationId)
          .maybeSingle(),
        savedDraft.customer_id
          ? supabase
              .from("customers")
              .select("name")
              .eq("id", savedDraft.customer_id)
              .eq("organization_id", organizationId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        savedDraft.property_id
          ? supabase
              .from("properties")
              .select("name,address")
              .eq("id", savedDraft.property_id)
              .eq("organization_id", organizationId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        supabase
          .from("email_reply_drafts")
          .select("id,source_ai_run_id,body,status")
          .eq("email_id", email.id)
          .eq("organization_id", organizationId)
          .maybeSingle(),
        supabase
          .from("order_drafts")
          .select("reviewed_analysis")
          .eq("id", savedDraft.id)
          .eq("organization_id", organizationId)
          .maybeSingle(),
      ]);

      if (
        runResult.error ||
        customerResult.error ||
        propertyResult.error ||
        replyResult.error
      ) {
        console.error("Failed to load AI review details", {
          code:
            runResult.error?.code ??
            customerResult.error?.code ??
            propertyResult.error?.code ??
            replyResult.error?.code,
        });
        throw new Error("Die gespeicherten Prüfdaten konnten nicht geladen werden.");
      }

      const analysis = emailAnalysisSchema.safeParse(runResult.data?.output_json);
      if (!analysis.success || !runResult.data) {
        throw new Error("Die gespeicherte Analyse ist ungültig oder unvollständig.");
      }
      initialReplyDraft = replyResult.data?.body ?? analysis.data.reply_draft;
      initialReplyDraftId = replyResult.data?.id ?? null;
      initialReplyDraftStatus =
        (replyResult.data?.status as "draft" | "approved" | undefined) ?? null;
      initialReplyAiRunId =
        replyResult.data?.source_ai_run_id ?? savedDraft.ai_run_id;
      let reviewed: ReturnType<typeof reviewedAnalysisSchema.parse> | null = null;
      if (reviewResult.error) {
        console.error("Could not load reviewed analysis", { code: reviewResult.error.code });
        reviewEditingError = "Korrekturen sind nicht verfügbar. Prüfe, ob Migration 023 ausgeführt wurde.";
      } else if (reviewResult.data?.reviewed_analysis) {
        const parsed = reviewedAnalysisSchema.safeParse(reviewResult.data.reviewed_analysis);
        if (!parsed.success) {
          reviewEditingError = "Gespeicherte Korrekturen sind ungültig und müssen geprüft werden.";
        } else if (parsed.data.ai_run_id === savedDraft.ai_run_id) {
          reviewed = parsed.data;
        }
      }

      initialDraft = {
        id: savedDraft.id,
        aiRunId: savedDraft.ai_run_id,
        status: savedDraft.status as OrderDraftView["status"],
        title: savedDraft.title,
        description: savedDraft.description,
        priority: savedDraft.priority,
        originalPriority: analysis.data.priority,
        priorityReason: analysis.data.priority_reason,
        priorityUncertain: analysis.data.priority_uncertain,
        confidence: Number(savedDraft.confidence),
        missingInformation: savedDraft.missing_information,
        customerId: savedDraft.customer_id,
        customerName: customerResult.data?.name ?? null,
        propertyId: savedDraft.property_id,
        propertyName: propertyResult.data?.name ?? null,
        propertyAddress: propertyResult.data?.address ?? null,
        autoCreateEligible: savedDraft.auto_create_eligible,
        classification: reviewed?.classification ?? analysis.data.classification,
        providerId: runResult.data.provider_id,
        createdOrderId: savedDraft.created_order_id,
        suggestions: {
          customerName: reviewed ? reviewed.customerName : analysis.data.customer_name,
          customerEmail: analysis.data.customer_email ?? email.from_address,
          contactName: reviewed ? reviewed.contactName : analysis.data.contact_name,
          customerPhone: reviewed ? reviewed.customerPhone : analysis.data.customer_phone,
          customerAddress: reviewed ? reviewed.customerAddress : analysis.data.customer_address,
          objectName: reviewed ? reviewed.objectName : analysis.data.object_name,
          objectAddress: reviewed ? reviewed.objectAddress : analysis.data.object_address,
        },
      };
    }
    if (initialReplyDraftId && email.provider === "microsoft_graph") {
      const { data: delivery, error: deliveryLookupError } = await supabase
        .from("email_reply_deliveries")
        .select("status")
        .eq("organization_id", organizationId)
        .eq("reply_id", initialReplyDraftId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (deliveryLookupError) {
        console.error("Could not load reply delivery status", { code: deliveryLookupError.code });
        deliveryError = "Der Versandstatus ist nicht verfügbar. Prüfe Migration 038.";
      } else if (delivery && ["sending", "accepted", "failed", "uncertain"].includes(delivery.status)) {
        deliveryStatus = delivery.status as typeof deliveryStatus;
      }
    }
    try {
      analysisStatus = await prepareEmailAnalysis(
        createAdminClient(),
        {
          organizationId,
          emailId: email.id,
          hasDraft: Boolean(savedDraft),
          emailFailed: email.processing_status === "failed",
          canAnalyze: externalAnalysisEnabled && organizationExternalAiConsent,
        },
        scheduleAutomaticEmailAnalysis,
      );
    } catch (statusError) {
      console.error("Email analysis status unavailable", {
        errorClass: statusError instanceof Error ? statusError.name : "UnknownError",
      });
      analysisStatusError = "Der Status der automatischen Analyse ist derzeit nicht verfügbar.";
    }
  }

  return (
    <div className="p-5 md:p-8">
      <p className="text-sm text-slate-500">E-Mail-Eingang</p>
      <h1 className="mt-1 break-words text-2xl font-semibold">{email.subject}</h1>

      <article className="mt-7 max-w-4xl rounded-xl border border-slate-200 bg-white">
        <dl className="grid gap-4 border-b border-slate-100 p-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Von</dt>
            <dd className="mt-1 break-all">{email.from_address}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Empfangen</dt>
            <dd className="mt-1">{formatDate(email.received_at, timezone)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">An</dt>
            <dd className="mt-1 break-all">{email.to_addresses.join(", ")}</dd>
          </div>
          {email.cc_addresses.length > 0 && (
            <div>
              <dt className="text-xs text-slate-500">CC</dt>
              <dd className="mt-1 break-all">{email.cc_addresses.join(", ")}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-slate-500">Verarbeitungsstatus</dt>
            <dd className="mt-1">
              <EmailStatusBadge status={email.processing_status} />
            </dd>
          </div>
          {email.processing_error && (
            <div role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">
              <dt className="text-xs font-medium">Verarbeitungshinweis</dt>
              <dd className="mt-1">{email.processing_error}</dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-slate-500">Klassifizierung</dt>
            <dd className="mt-1">
              {email.classification
                ? classificationLabels[email.classification] ?? email.classification
                : "Noch nicht klassifiziert"}
            </dd>
          </div>
        </dl>

        <div className="min-h-48 whitespace-pre-wrap break-words p-5 text-sm leading-6 text-slate-700">
          {email.text_body || "Kein Klartext-Inhalt vorhanden."}
        </div>

        {email.email_attachments.length > 0 && (
          <section className="border-t border-slate-100 p-5">
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
              <Paperclip className="h-4 w-4" />
              Anhänge
            </h2>
            <p className="mb-3 text-sm text-slate-600">
              Anhänge werden derzeit nicht von der KI analysiert oder an
              OpenRouter übertragen. Bitte prüfe benötigte Informationen separat.
            </p>
            <ul className="space-y-2">
              {email.email_attachments.map((attachment) => (
                <li
                  key={attachment.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <span className="break-all">{attachment.filename}</span>
                  <span className="text-xs text-slate-500">
                    {attachmentSecurityStatus(attachment.scan_status)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>
      {canReviewAi && (
        <EmailAnalysisReview
          emailId={email.id}
          senderAddress={email.from_address}
          initialDraft={initialDraft}
          initialReplyDraft={initialReplyDraft}
          initialReplyDraftId={initialReplyDraftId}
          initialReplyDraftStatus={initialReplyDraftStatus}
          initialReplyAiRunId={initialReplyAiRunId}
          customers={assignmentCustomers}
          properties={assignmentProperties}
          externalAnalysisEnabled={externalAnalysisEnabled}
          organizationExternalAiConsent={organizationExternalAiConsent}
          analysisStatus={analysisStatus}
          analysisStatusError={analysisStatusError}
          reviewEditingError={reviewEditingError}
          microsoftReplyAvailable={email.provider === "microsoft_graph"}
          sourceMailboxId={email.mailbox_id}
          replyMailboxes={replyMailboxes}
          initialDeliveryStatus={deliveryStatus}
          deliveryError={deliveryError}
          key={`${email.id}-${initialDraft?.id ?? "no-draft"}`}
        />
      )}
    </div>
  );
}
