"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { refreshNotificationCounts } from "@/components/layout/notification-counts";
import { EmailPriorityBadge, emailPriorityLabels as priorityLabels } from "@/components/email/email-badges";
import type { EmailAnalysisStatus } from "@/modules/ai/email-analysis-status";
import type { CustomerFromReview } from "@/modules/ai/customer-from-review";
import type { PropertyFromReview } from "@/modules/ai/property-from-review";

export type CustomerReviewView = {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
};

export type PropertyReviewView = {
  id: string;
  customerId: string;
  name: string;
  address: string | null;
};

export type OrderDraftView = {
  id: string;
  aiRunId: string;
  status: "pending_review" | "rejected" | "created";
  title: string;
  description: string;
  priority: string;
  originalPriority: string;
  priorityReason: string | null;
  priorityUncertain: boolean | null;
  confidence: number;
  missingInformation: string[];
  customerId: string | null;
  customerName: string | null;
  propertyId: string | null;
  propertyName: string | null;
  propertyAddress: string | null;
  autoCreateEligible: boolean;
  classification: string;
  providerId: string;
  createdOrderId: string | null;
  suggestions: {
    customerName: string | null;
    customerEmail: string | null;
    contactName: string | null;
    customerPhone: string | null;
    customerAddress: string | null;
    objectName: string | null;
    objectAddress: string | null;
  };
};

const classificationLabels: Record<string, string> = {
  new_order: "Neuer Auftrag",
  reply: "Antwort auf Vorgang",
  customer_question: "Kundenrückfrage",
  invoice: "Rechnung",
  advertisement: "Werbung",
  other: "Sonstige",
};

const suggestionFields: Array<{ key: keyof OrderDraftView["suggestions"]; label: string; max: number }> = [
  { key: "customerName", label: "Kundenname", max: 200 },
  { key: "contactName", label: "Ansprechpartner", max: 200 },
  { key: "customerPhone", label: "Telefon", max: 50 },
  { key: "customerAddress", label: "Kundenadresse", max: 300 },
  { key: "objectName", label: "Einsatzort", max: 200 },
  { key: "objectAddress", label: "Einsatzortadresse", max: 300 },
];

function normalizedName(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("de-DE")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function EmailAnalysisReview({
  emailId,
  senderAddress,
  initialDraft,
  initialReplyDraft,
  initialReplyDraftId,
  initialReplyDraftStatus,
  initialReplyAiRunId,
  customers,
  properties,
  externalAnalysisEnabled,
  organizationExternalAiConsent,
  analysisStatus,
  analysisStatusError,
  reviewEditingError,
  microsoftReplyAvailable,
  sourceMailboxId,
  replyMailboxes,
  initialDeliveryStatus,
  deliveryError,
}: {
  emailId: string;
  senderAddress: string;
  initialDraft: OrderDraftView | null;
  initialReplyDraft: string | null;
  initialReplyDraftId: string | null;
  initialReplyDraftStatus: "draft" | "approved" | null;
  initialReplyAiRunId: string | null;
  customers: CustomerReviewView[];
  properties: PropertyReviewView[];
  externalAnalysisEnabled: boolean;
  organizationExternalAiConsent: boolean;
  analysisStatus: EmailAnalysisStatus | null;
  analysisStatusError: string | null;
  reviewEditingError: string | null;
  microsoftReplyAvailable: boolean;
  sourceMailboxId: string | null;
  replyMailboxes: Array<{ id: string; email: string }>;
  initialDeliveryStatus: "sending" | "accepted" | "failed" | "uncertain" | null;
  deliveryError: string | null;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(initialDraft);
  const [replyDraft, setReplyDraft] = useState(initialReplyDraft);
  const [replyDraftId, setReplyDraftId] = useState(initialReplyDraftId);
  const [savedReplyDraft, setSavedReplyDraft] = useState(
    initialReplyDraftId ? initialReplyDraft : null,
  );
  const [replyDraftStatus, setReplyDraftStatus] = useState<
    "draft" | "approved"
  >(initialReplyDraftStatus ?? "draft");
  const [replyAiRunId, setReplyAiRunId] = useState(initialReplyAiRunId);
  const [sentLocally, setSentLocally] = useState(false);
  const [selectedMailboxId, setSelectedMailboxId] = useState(replyMailboxes.length === 1 ? replyMailboxes[0].id : "");
  const deliveryStatus = sentLocally ? "accepted" : initialDeliveryStatus;
  const [availableCustomers, setAvailableCustomers] = useState(customers);
  const [availableProperties, setAvailableProperties] = useState(properties);
  const [selectedCustomerId, setSelectedCustomerId] = useState(
    initialDraft?.customerId ?? "",
  );
  const [selectedPropertyId, setSelectedPropertyId] = useState(
    initialDraft?.propertyId ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolutionNotice, setResolutionNotice] = useState<string | null>(null);
  const [reviewForm, setReviewForm] = useState<{
    title: string;
    description: string;
    priority: string;
    classification: string;
    missingInformation: string;
    suggestions: OrderDraftView["suggestions"];
  } | null>(null);
  const [customerForm, setCustomerForm] = useState<CustomerFromReview | null>(null);
  const [propertyForm, setPropertyForm] = useState<PropertyFromReview | null>(null);
  const senderLocalPart = senderAddress.split("@", 1)[0] ?? "";
  const suggestedCustomerName = draft?.suggestions.customerName;
  const suggestedCustomerMatches = suggestedCustomerName
    ? availableCustomers.filter((customer) => {
        const customerName = normalizedName(customer.name);
        const suggestedName = normalizedName(suggestedCustomerName);
        return (
          customerName === suggestedName ||
          customerName.includes(suggestedName) ||
          suggestedName.includes(customerName)
        );
      })
    : [];
  const customerManagementHref = `/customers?email=${encodeURIComponent(senderAddress)}&name=${encodeURIComponent(suggestedCustomerName ?? senderLocalPart)}`;
  const displayedMissingInformation = draft?.missingInformation.filter((item) =>
    !(draft.customerId && item === "Kunde muss geprüft und zugeordnet werden") &&
    !(draft.propertyId && item === "Objekt muss geprüft und zugeordnet werden"),
  ) ?? [];

  useEffect(() => {
    if (!externalAnalysisEnabled || !organizationExternalAiConsent ||
        (analysisStatus !== "queued" && analysisStatus !== "processing")) return;
    const timer = setInterval(() => router.refresh(), 5_000);
    return () => clearInterval(timer);
  }, [analysisStatus, externalAnalysisEnabled, organizationExternalAiConsent, router]);

  async function sendAction(
    path: string,
    body: Record<string, unknown>,
  ): Promise<{
    emailId?: string;
    draft?: OrderDraftView;
    replyDraft?: string | null;
    aiRunId?: string;
    replyDraftId?: string;
    replyDraftStatus?: "draft" | "approved";
    orderId?: string;
    status?: string;
    customerId?: string | null;
    customerName?: string | null;
    customer?: CustomerReviewView;
    propertyId?: string | null;
    propertyName?: string | null;
    property?: PropertyReviewView;
    entityResolution?: {
      customerCreated: boolean;
      propertyCreated: boolean;
    };
  }> {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = (await response.json()) as {
      emailId?: string;
      draft?: OrderDraftView;
      replyDraft?: string | null;
      aiRunId?: string;
      replyDraftId?: string;
      replyDraftStatus?: "draft" | "approved";
      orderId?: string;
      status?: string;
      error?: string;
      customer?: CustomerReviewView;
      property?: PropertyReviewView;
      entityResolution?: {
        customerCreated: boolean;
        propertyCreated: boolean;
      };
    };
    if (!response.ok) throw new Error(result.error ?? "Die Aktion ist fehlgeschlagen.");
    return result;
  }

  async function saveAssignment() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    setResolutionNotice(null);
    try {
      const result = await sendAction("/api/ai/assign-draft", {
        draftId: draft.id,
        customerId: selectedCustomerId || null,
        propertyId: selectedPropertyId || null,
      });
      if (result.customerId !== (selectedCustomerId || null) ||
          result.propertyId !== (selectedPropertyId || null)) {
        throw new Error("Die gespeicherte Zuordnung konnte nicht bestätigt werden. Bitte lade die Seite neu.");
      }
      setDraft({
        ...draft,
        customerId: result.customerId ?? null,
        customerName: result.customerName ?? null,
        propertyId: result.propertyId ?? null,
        propertyName: result.propertyName ?? null,
        propertyAddress: availableProperties.find((property) => property.id === result.propertyId)?.address ?? null,
      });
      setResolutionNotice("Kunden- und Einsatzortzuordnung gespeichert.");
      router.refresh();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Zuordnung konnte nicht gespeichert werden.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveReview() {
    if (!draft || !reviewForm) return;
    setBusy(true);
    setError(null);
    try {
      const clean = (value: string | null) => value?.trim() || null;
      const suggestions = {
        customerName: clean(reviewForm.suggestions.customerName),
        contactName: clean(reviewForm.suggestions.contactName),
        customerPhone: clean(reviewForm.suggestions.customerPhone),
        customerAddress: clean(reviewForm.suggestions.customerAddress),
        objectName: clean(reviewForm.suggestions.objectName),
        objectAddress: clean(reviewForm.suggestions.objectAddress),
      };
      const missingInformation = reviewForm.missingInformation.split("\n").map((item) => item.trim()).filter(Boolean);
      const result = await sendAction("/api/ai/review-draft", {
        draftId: draft.id,
        title: reviewForm.title,
        description: reviewForm.description,
        priority: reviewForm.priority,
        missingInformation,
        reviewed: { ai_run_id: draft.aiRunId, classification: reviewForm.classification, ...suggestions },
      });
      if (result.emailId !== emailId) throw new Error("Die gespeicherten Korrekturen konnten nicht bestätigt werden.");
      setDraft({
        ...draft,
        title: reviewForm.title.trim(),
        description: reviewForm.description.trim(),
        priority: reviewForm.priority,
        classification: reviewForm.classification,
        missingInformation,
        suggestions: { ...suggestions, customerEmail: draft.suggestions.customerEmail },
      });
      setReviewForm(null);
      setResolutionNotice("Korrekturen gespeichert. Kunden und Aufträge wurden nicht automatisch angelegt.");
      router.refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Die Korrekturen konnten nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  }

  async function saveCustomer() {
    if (!customerForm) return;
    if (customerForm.customerId && !window.confirm("Die angezeigten Kundendaten werden in den Stammdaten gespeichert. Fortfahren?")) return;
    setBusy(true);
    setError(null);
    setResolutionNotice(null);
    try {
      const result = await sendAction("/api/ai/review-customer", customerForm);
      if (!result.customer || (customerForm.customerId && result.customer.id !== customerForm.customerId)) {
        throw new Error("Die gespeicherten Kundendaten konnten nicht bestätigt werden. Bitte lade die Seite neu.");
      }
      const customer = result.customer;
      setAvailableCustomers((current) => [...current.filter((item) => item.id !== customer.id), customer]
        .sort((a, b) => a.name.localeCompare(b.name, "de")));
      if (draft?.customerId === customer.id) setDraft({ ...draft, customerName: customer.name });
      if (selectedCustomerId !== customer.id) setSelectedPropertyId("");
      setSelectedCustomerId(customer.id);
      setCustomerForm(null);
      setResolutionNotice("Kundendaten gespeichert. Bitte prüfe die Auswahl und speichere die Zuordnung.");
      router.refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Die Kundendaten konnten nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  }

  async function saveProperty() {
    if (!propertyForm) return;
    if (propertyForm.propertyId && !window.confirm("Die angezeigten Einsatzortdaten werden in den Stammdaten gespeichert. Fortfahren?")) return;
    setBusy(true);
    setError(null);
    setResolutionNotice(null);
    try {
      const result = await sendAction("/api/ai/review-property", propertyForm);
      if (!result.property || result.property.customerId !== propertyForm.customerId ||
          (propertyForm.propertyId && result.property.id !== propertyForm.propertyId)) {
        throw new Error("Der gespeicherte Einsatzort konnte nicht bestätigt werden. Bitte lade die Seite neu.");
      }
      const property = result.property;
      setAvailableProperties((current) => [...current.filter((item) => item.id !== property.id), property]
        .sort((a, b) => a.name.localeCompare(b.name, "de")));
      if (draft?.propertyId === property.id) setDraft({ ...draft, propertyName: property.name, propertyAddress: property.address });
      setSelectedPropertyId(property.id);
      setPropertyForm(null);
      setResolutionNotice("Einsatzort gespeichert. Bitte prüfe die Auswahl und speichere die Zuordnung.");
      router.refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Der Einsatzort konnte nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  }

  async function analyze(replaceRejectedDraft = false) {
    if (
      replaceRejectedDraft &&
      !window.confirm(
        "Die bisherige abgelehnte Analyse wird ersetzt. Der vorherige KI-Lauf bleibt in der Historie erhalten. Fortfahren?",
      )
    ) {
      return;
    }

    setBusy(true);
    setIsAnalyzing(true);
    setError(null);
    try {
      const result = await sendAction("/api/ai/analyze-email", {
        emailId,
        replaceRejectedDraft,
      });
      if (result.draft) {
        const analyzedDraft = result.draft;
        setDraft(analyzedDraft);
        setReplyDraft(result.replyDraft ?? null);
        setReplyDraftId(null);
        setSavedReplyDraft(null);
        setReplyDraftStatus("draft");
        setReplyAiRunId(result.aiRunId ?? null);
        setSelectedCustomerId(analyzedDraft.customerId ?? "");
        setSelectedPropertyId(analyzedDraft.propertyId ?? "");

        if (analyzedDraft.customerId && analyzedDraft.customerName) {
          const customerId = analyzedDraft.customerId;
          const customerName = analyzedDraft.customerName;
          setAvailableCustomers((current) =>
            current.some((customer) => customer.id === customerId)
              ? current
              : [...current, { id: customerId, name: customerName, contactName: null, email: null, phone: null, address: null }],
          );
        }
        if (
          analyzedDraft.propertyId &&
          analyzedDraft.propertyName &&
          analyzedDraft.customerId
        ) {
          const property = {
            id: analyzedDraft.propertyId,
            customerId: analyzedDraft.customerId,
            name: analyzedDraft.propertyName,
            address: analyzedDraft.propertyAddress,
          };
          setAvailableProperties((current) =>
            current.some((item) => item.id === property.id)
              ? current
              : [...current, property],
          );
        }

        setResolutionNotice(
          [
            analyzedDraft.customerName
              ? `Kunde „${analyzedDraft.customerName}“ ist bereits zugeordnet`
              : "Kunde konnte nicht eindeutig erkannt werden",
            analyzedDraft.propertyName
              ? `Einsatzort „${analyzedDraft.propertyName}“ ist bereits zugeordnet`
              : "Einsatzort konnte nicht eindeutig erkannt werden",
          ]
            .filter((message): message is string => Boolean(message))
            .join(" · "),
        );
        router.refresh();
      }
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Analyse konnte nicht ausgeführt werden.",
      );
    } finally {
      setBusy(false);
      setIsAnalyzing(false);
    }
  }

  async function saveReplyDraft() {
    if (!replyDraft?.trim() || !replyAiRunId) return;
    setBusy(true);
    setError(null);
    try {
      const result = await sendAction("/api/email/reply-draft", {
        emailId,
        sourceAiRunId: replyAiRunId,
        body: replyDraft,
      });
      if (!result.replyDraftId || result.replyDraftStatus !== "draft" || typeof result.replyDraft !== "string") {
        throw new Error("Der gespeicherte Antwortentwurf konnte nicht bestätigt werden. Bitte lade die Seite neu.");
      }
      setReplyDraftId(result.replyDraftId);
      setReplyDraft(result.replyDraft);
      setSavedReplyDraft(result.replyDraft);
      setReplyDraftStatus("draft");
      setResolutionNotice("Antwortentwurf gespeichert, aber noch nicht freigegeben.");
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Antwortentwurf konnte nicht gespeichert werden.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function approveReplyDraft() {
    if (!replyDraftId || savedReplyDraft === null || replyDraft !== savedReplyDraft) return;
    setBusy(true);
    setError(null);
    try {
      await sendAction("/api/email/approve-reply", { replyDraftId, expectedBody: savedReplyDraft });
      setReplyDraftStatus("approved");
      setResolutionNotice(
        "Antwort freigegeben. Sie wurde noch nicht versendet.",
      );
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Antwort konnte nicht freigegeben werden.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function sendReplyDraft() {
    if (!replyDraftId || !window.confirm(`Die freigegebene Antwort jetzt an ${senderAddress} senden?`)) return;
    setBusy(true);
    setError(null);
    try {
      const result = await sendAction("/api/email/send-reply", {
        replyDraftId,
        ...(!sourceMailboxId && selectedMailboxId ? { mailboxId: selectedMailboxId } : {}),
      });
      if (result.status !== "accepted") throw new Error("Der Versand konnte nicht bestätigt werden.");
      setSentLocally(true);
      setResolutionNotice("Microsoft hat die Antwort zum Versand angenommen.");
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Antwort konnte nicht versendet werden.");
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  async function approve() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const result = await sendAction("/api/ai/approve-draft", {
        draftId: draft.id,
        customerId: selectedCustomerId || null,
        propertyId: selectedPropertyId || null,
      });
      setDraft({ ...draft, status: "created", createdOrderId: result.orderId ?? null });
      refreshNotificationCounts();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Auftrag konnte nicht freigegeben werden.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      await sendAction("/api/ai/reject-draft", { draftId: draft.id });
      setDraft({ ...draft, status: "rejected" });
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Entwurf konnte nicht abgelehnt werden.",
      );
    } finally {
      setBusy(false);
    }
  }

  const statusLabels: Record<EmailAnalysisStatus, string> = {
    queued: "Wartet auf Analyse",
    processing: "Wird automatisch analysiert",
    completed: "Analyse abgeschlossen",
    failed: "Analyse fehlgeschlagen",
  };
  const analysisControls = (
    <div className="mt-4 flex flex-wrap items-start gap-3">
      <div className="w-full text-sm" aria-live="polite">
        <p>{analysisStatusError ?? (isAnalyzing ? "Wird analysiert" : analysisStatus ? statusLabels[analysisStatus] : "Analysestatus nicht verfügbar")}</p>
        {!organizationExternalAiConsent && (
          <p className="mt-2 text-amber-800">Die Organisationsfreigabe für externe KI ist nicht aktiviert.</p>
        )}
        {organizationExternalAiConsent && !externalAnalysisEnabled && (
          <p className="mt-2 text-amber-800">OpenRouter ist auf dem Server nicht vollständig konfiguriert.</p>
        )}
        {externalAnalysisEnabled && organizationExternalAiConsent &&
          (analysisStatus === "failed" || draft?.status === "rejected") &&
          replyDraftStatus !== "approved" && (
          <Button
            type="button"
            variant="secondary"
            className="mt-2"
            onClick={() => analyze(draft?.status === "rejected")}
            disabled={busy || Boolean(reviewForm) || Boolean(customerForm) || Boolean(propertyForm)}
          >
            {isAnalyzing ? "Analysiere …" : "Analyse erneut versuchen"}
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <section className="mt-7 max-w-4xl rounded-xl border border-indigo-200 bg-indigo-50/50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-indigo-700">
            Externe KI-Verarbeitung
          </p>
          <h2 className="mt-1 text-lg font-semibold">E-Mail prüfen</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Externe KI-Verarbeitung gemäß den{" "}
            <Link href="/settings#external-ai" className="underline">
              Unternehmenseinstellungen
            </Link>
            . Aufträge bleiben prüfpflichtig.
          </p>
        </div>
      </div>
      {analysisControls}

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {resolutionNotice && (
        <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          {resolutionNotice}
        </p>
      )}

      {draft && (
        <div className="mt-5 rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {classificationLabels[draft.classification] ?? draft.classification}
            </p>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
              {draft.status === "pending_review"
                ? "Freigabe erforderlich"
                : draft.status === "created"
                  ? "Auftrag erstellt"
                  : "Abgelehnt"}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Analysequelle:{" "}
            {draft.providerId === "openrouter" ? "OpenRouter" : draft.providerId}
          </p>
          <h3 className="mt-4 font-semibold">{draft.title}</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
            {draft.description}
          </p>
          {draft.status === "pending_review" && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              {reviewEditingError && <p role="alert" className="mb-2 text-sm text-amber-800">{reviewEditingError}</p>}
              {!reviewForm ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy || Boolean(customerForm) || Boolean(propertyForm) || Boolean(reviewEditingError)}
                  onClick={() => {
                    setError(null);
                    setResolutionNotice(null);
                    setReviewForm({
                      title: draft.title,
                      description: draft.description,
                      priority: draft.priority,
                      classification: draft.classification,
                      missingInformation: displayedMissingInformation.join("\n"),
                      suggestions: { ...draft.suggestions },
                    });
                  }}
                >
                  Erkannte Angaben bearbeiten
                </Button>
              ) : (
                <div className="grid gap-3">
                  <p className="text-sm text-slate-600">Die Korrekturen ändern keine Kundenstammdaten und erstellen keinen Auftrag.</p>
                  <label className="text-sm font-medium">Klassifizierung
                    <select className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" value={reviewForm.classification}
                      onChange={(event) => setReviewForm({ ...reviewForm, classification: event.target.value })}>
                      {Object.entries(classificationLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-medium">Titel
                    <input className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" maxLength={200} value={reviewForm.title}
                      onChange={(event) => setReviewForm({ ...reviewForm, title: event.target.value })} />
                  </label>
                  <label className="text-sm font-medium">Beschreibung
                    <textarea className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" maxLength={10000} rows={4} value={reviewForm.description}
                      onChange={(event) => setReviewForm({ ...reviewForm, description: event.target.value })} />
                  </label>
                  <label className="text-sm font-medium">Priorität
                    <select className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" value={reviewForm.priority}
                      onChange={(event) => setReviewForm({ ...reviewForm, priority: event.target.value })}>
                      {Object.entries(priorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {suggestionFields.map(({ key, label, max }) => (
                      <label key={key} className="text-sm font-medium">{label}
                        <input className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" maxLength={max} value={reviewForm.suggestions[key] ?? ""}
                          onChange={(event) => setReviewForm({ ...reviewForm, suggestions: { ...reviewForm.suggestions, [key]: event.target.value } })} />
                      </label>
                    ))}
                  </div>
                  <label className="text-sm font-medium">Fehlende Informationen (eine pro Zeile)
                    <textarea className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" rows={3} value={reviewForm.missingInformation}
                      onChange={(event) => setReviewForm({ ...reviewForm, missingInformation: event.target.value })} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" onClick={saveReview} disabled={busy}>Korrekturen speichern</Button>
                    <Button type="button" variant="secondary" onClick={() => setReviewForm(null)} disabled={busy}>Abbrechen</Button>
                  </div>
                </div>
              )}
            </div>
          )}
          {replyDraft !== null && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-semibold">
                Antwortentwurf
                {replyDraftStatus === "approved"
                  ? deliveryStatus === "accepted" ? " · zum Versand angenommen" : " · freigegeben"
                  : " · noch nicht freigegeben"}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Prüfe den Text. Eine Freigabe versendet die Antwort nicht automatisch.
              </p>
              <textarea
                aria-label="Antwortvorschlag"
                readOnly={busy || replyDraftStatus === "approved"}
                value={replyDraft}
                onChange={(event) => setReplyDraft(event.target.value)}
                rows={5}
                className="mt-3 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm leading-6"
              />
              {replyDraftStatus === "draft" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    onClick={saveReplyDraft}
                    disabled={busy || !replyDraft.trim() || !replyAiRunId}
                  >
                    Antwortentwurf speichern
                  </Button>
                  {replyDraftId && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={approveReplyDraft}
                      disabled={busy || replyDraft !== savedReplyDraft}
                    >
                      Antwort ausdrücklich freigeben
                    </Button>
                  )}
                </div>
              )}
              {replyDraftStatus === "draft" && replyDraftId && replyDraft !== savedReplyDraft && (
                <p className="mt-2 text-xs text-slate-600">
                  Speichere die Änderungen, bevor du die Antwort freigibst.
                </p>
              )}
              {replyDraftStatus === "approved" && microsoftReplyAvailable && (
                <div className="mt-3">
                  {deliveryError ? (
                    <p role="alert" className="text-sm text-amber-800">{deliveryError}</p>
                  ) : deliveryStatus === "sending" || deliveryStatus === "uncertain" ? (
                    <p role="alert" className="text-sm text-amber-800">
                      Versandstatus noch nicht bestätigt. Bitte den Gesendet-Ordner prüfen; erneuter Versand ist gesperrt.
                    </p>
                  ) : deliveryStatus === "accepted" ? (
                    <p className="text-sm text-slate-600">Microsoft hat die Antwort zum Versand angenommen.</p>
                  ) : (
                    <>
                      {!sourceMailboxId && replyMailboxes.length > 1 && (
                        <label className="mb-3 block text-sm">
                          Ursprüngliches Postfach
                          <select value={selectedMailboxId} onChange={(event) => setSelectedMailboxId(event.target.value)} className="ml-2 rounded-lg border border-slate-300 px-2 py-1">
                            <option value="">Bitte auswählen</option>
                            {replyMailboxes.map((mailbox) => <option key={mailbox.id} value={mailbox.id}>{mailbox.email}</option>)}
                          </select>
                        </label>
                      )}
                      <Button type="button" disabled={busy || !replyDraftId || (!sourceMailboxId && replyMailboxes.length > 1 && !selectedMailboxId)} onClick={sendReplyDraft}>
                        Freigegebene Antwort senden
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Kunde</dt>
              <dd>{draft.customerName ?? "Nicht eindeutig zugeordnet"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Einsatzort</dt>
              <dd>{draft.propertyName ?? "Nicht eindeutig zugeordnet"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Priorität</dt>
              <dd className="mt-1"><EmailPriorityBadge priority={draft.priority} showPrefix={false} /></dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">KI-Einschätzung der ursprünglichen Analyse (nicht kalibriert)</dt>
              <dd>{Math.round(draft.confidence * 100)} %</dd>
            </div>
          </dl>

          <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">
            <p className="font-medium">Ursprüngliche KI-Priorität: {priorityLabels[draft.originalPriority] ?? draft.originalPriority}</p>
            <p className="mt-1 text-slate-600">
              {draft.priorityReason ?? "Für diese Analyse liegt keine Prioritätsbegründung vor."}
            </p>
            {draft.priorityUncertain === true && (
              <p className="mt-1 text-amber-700">Die KI stuft diese Priorität als unsicher ein. Bitte besonders sorgfältig prüfen.</p>
            )}
            {draft.priority !== draft.originalPriority && (
              <p className="mt-1 text-slate-600">Die aktuelle Priorität wurde bei der Prüfung geändert.</p>
            )}
          </div>

          {(draft.suggestions.customerName ||
            draft.suggestions.customerEmail ||
            draft.suggestions.contactName ||
            draft.suggestions.customerPhone ||
            draft.suggestions.customerAddress ||
            draft.suggestions.objectName ||
            draft.suggestions.objectAddress) && (
            <section className="mt-4 rounded-lg bg-slate-50 p-3">
              <h4 className="text-sm font-semibold">
                Erkannte Angaben – Vorschläge, nicht in Stammdaten übernommen
              </h4>
              <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                {draft.suggestions.customerName && (
                  <div>
                    <dt className="text-xs text-slate-500">Kundenname</dt>
                    <dd>{draft.suggestions.customerName}</dd>
                  </div>
                )}
                {draft.suggestions.customerEmail && (
                  <div>
                    <dt className="text-xs text-slate-500">E-Mail-Vorschlag · bitte prüfen</dt>
                    <dd>{draft.suggestions.customerEmail}</dd>
                  </div>
                )}
                {draft.suggestions.contactName && (
                  <div>
                    <dt className="text-xs text-slate-500">Ansprechpartner</dt>
                    <dd>{draft.suggestions.contactName}</dd>
                  </div>
                )}
                {draft.suggestions.customerPhone && (
                  <div>
                    <dt className="text-xs text-slate-500">Telefon</dt>
                    <dd>{draft.suggestions.customerPhone}</dd>
                  </div>
                )}
                {draft.suggestions.customerAddress && (
                  <div>
                    <dt className="text-xs text-slate-500">Kundenadresse</dt>
                    <dd>{draft.suggestions.customerAddress}</dd>
                  </div>
                )}
                {draft.suggestions.objectName && (
                  <div>
                    <dt className="text-xs text-slate-500">Einsatzort</dt>
                    <dd>{draft.suggestions.objectName}</dd>
                  </div>
                )}
                {draft.suggestions.objectAddress && (
                  <div>
                    <dt className="text-xs text-slate-500">Einsatzortadresse</dt>
                    <dd>{draft.suggestions.objectAddress}</dd>
                  </div>
                )}
              </dl>
              {suggestedCustomerMatches.length > 0 && (
                <p className="mt-2 text-sm text-indigo-800">
                  Mögliche bestehende Kunden:{" "}
                  {suggestedCustomerMatches.map((customer) => customer.name).join(", ")}.
                  Bitte prüfe die Zuordnung vor der Freigabe.
                </p>
              )}
            </section>
          )}

          {draft.status === "pending_review" && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">
                Kunde zuordnen
                <select
                  value={selectedCustomerId}
                  disabled={availableCustomers.length === 0 || busy || Boolean(customerForm) || Boolean(propertyForm)}
                  onChange={(event) => {
                    setSelectedCustomerId(event.target.value);
                    setSelectedPropertyId("");
                  }}
                  className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
                >
                  <option value="">
                    {availableCustomers.length === 0
                      ? "Keine aktiven Kunden vorhanden"
                      : "Kunde auswählen"}
                  </option>
                  {availableCustomers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium">
                Einsatzort zuordnen
                <select
                  value={selectedPropertyId}
                  disabled={!selectedCustomerId || busy || Boolean(customerForm) || Boolean(propertyForm)}
                  onChange={(event) => setSelectedPropertyId(event.target.value)}
                  className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
                >
                  <option value="">
                    {!selectedCustomerId
                      ? "Zuerst Kunden auswählen"
                      : availableProperties.some(
                            (property) =>
                              property.customerId === selectedCustomerId,
                          )
                        ? "Kein Einsatzort"
                        : "Noch kein Einsatzort für diesen Kunden"}
                  </option>
                  {availableProperties
                    .filter(
                      (property) =>
                        property.customerId === selectedCustomerId,
                    )
                    .map((property) => (
                      <option key={property.id} value={property.id}>
                        {property.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          )}
          {draft.status === "pending_review" && (
            <div className="mt-4 rounded-lg border border-slate-200 p-3">
              {!customerForm ? (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" disabled={busy || Boolean(reviewForm) || Boolean(propertyForm)} onClick={() => {
                    setError(null);
                    setResolutionNotice(null);
                    setCustomerForm({
                      customerId: null,
                      name: draft.suggestions.customerName ?? "",
                      contactName: draft.suggestions.contactName ?? "",
                      email: draft.suggestions.customerEmail ?? "",
                      phone: draft.suggestions.customerPhone ?? "",
                      address: draft.suggestions.customerAddress ?? "",
                    });
                  }}>Neuen Kunden aus Vorschlag anlegen</Button>
                  {selectedCustomerId && (
                    <Button type="button" variant="secondary" disabled={busy || Boolean(reviewForm) || Boolean(propertyForm)} onClick={() => {
                      const customer = availableCustomers.find((item) => item.id === selectedCustomerId);
                      if (!customer) {
                        setError("Der ausgewählte Kunde ist nicht mehr verfügbar. Bitte lade die Seite neu.");
                        return;
                      }
                      setError(null);
                      setResolutionNotice(null);
                      setCustomerForm({
                        customerId: customer.id,
                        name: customer.name,
                        contactName: customer.contactName || draft.suggestions.contactName || "",
                        email: customer.email || draft.suggestions.customerEmail || "",
                        phone: customer.phone || draft.suggestions.customerPhone || "",
                        address: customer.address || draft.suggestions.customerAddress || "",
                      });
                    }}>Ausgewählten Kunden bearbeiten</Button>
                  )}
                </div>
              ) : (
                <div className="grid gap-3">
                  <p className="text-sm text-slate-600">Prüfe alle Angaben. Erst durch Speichern werden die Kundenstammdaten angelegt oder geändert.</p>
                  {([
                    { key: "name", label: "Kundenname", type: "text", max: 200 },
                    { key: "contactName", label: "Ansprechpartner", type: "text", max: 200 },
                    { key: "email", label: "E-Mail", type: "email", max: 254 },
                    { key: "phone", label: "Telefon", type: "tel", max: 50 },
                    { key: "address", label: "Kundenadresse", type: "text", max: 300 },
                  ] as const).map(({ key, label, type, max }) => (
                    <label key={key} className="text-sm font-medium">{label}
                      <input type={type} maxLength={max} value={customerForm[key]} disabled={busy}
                        onChange={(event) => setCustomerForm({ ...customerForm, [key]: event.target.value })}
                        className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                    </label>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" onClick={saveCustomer} disabled={busy}>
                      {customerForm.customerId ? "Kundendaten ausdrücklich speichern" : "Kunden ausdrücklich anlegen"}
                    </Button>
                    <Button type="button" variant="secondary" onClick={() => setCustomerForm(null)} disabled={busy}>Abbrechen</Button>
                  </div>
                </div>
              )}
              {draft.status === "pending_review" && (
                <div className="mt-4 rounded-lg border border-slate-200 p-3">
                  {!propertyForm ? (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="secondary"
                        disabled={busy || !selectedCustomerId || Boolean(reviewForm) || Boolean(customerForm)}
                        onClick={() => {
                          setError(null);
                          setResolutionNotice(null);
                          setPropertyForm({
                            propertyId: null,
                            customerId: selectedCustomerId,
                            name: draft.suggestions.objectName ?? "",
                            address: draft.suggestions.objectAddress ?? "",
                          });
                        }}>Neuen Einsatzort aus Vorschlag anlegen</Button>
                      {selectedPropertyId && (
                        <Button type="button" variant="secondary"
                          disabled={busy || Boolean(reviewForm) || Boolean(customerForm)}
                          onClick={() => {
                            const property = availableProperties.find((item) =>
                              item.id === selectedPropertyId && item.customerId === selectedCustomerId);
                            if (!property) {
                              setError("Der ausgewählte Einsatzort ist nicht mehr verfügbar. Bitte lade die Seite neu.");
                              return;
                            }
                            setError(null);
                            setResolutionNotice(null);
                            setPropertyForm({
                              propertyId: property.id,
                              customerId: property.customerId,
                              name: property.name,
                              address: property.address || draft.suggestions.objectAddress || "",
                            });
                          }}>Ausgewählten Einsatzort bearbeiten</Button>
                      )}
                      {!selectedCustomerId && (
                        <p className="w-full text-sm text-slate-600">Wähle zuerst einen Kunden für den Einsatzort aus.</p>
                      )}
                    </div>
                  ) : (
                    <div className="grid gap-3">
                      <p className="text-sm text-slate-600">Prüfe Name und Adresse. Erst durch Speichern wird der Einsatzort angelegt oder geändert.</p>
                      <label className="text-sm font-medium">Einsatzort
                        <input type="text" maxLength={200} value={propertyForm.name} disabled={busy}
                          onChange={(event) => setPropertyForm({ ...propertyForm, name: event.target.value })}
                          className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                      </label>
                      <label className="text-sm font-medium">Einsatzortadresse
                        <input type="text" maxLength={300} value={propertyForm.address} disabled={busy}
                          onChange={(event) => setPropertyForm({ ...propertyForm, address: event.target.value })}
                          className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" onClick={saveProperty} disabled={busy}>
                          {propertyForm.propertyId ? "Einsatzort ausdrücklich speichern" : "Einsatzort ausdrücklich anlegen"}
                        </Button>
                        <Button type="button" variant="secondary" onClick={() => setPropertyForm(null)} disabled={busy}>Abbrechen</Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {draft.status === "pending_review" && (
            <p className="mt-3 text-sm text-slate-600">
              Kunden nicht gefunden?{" "}
              <Link
                className="font-medium text-indigo-700 underline"
                href={customerManagementHref}
              >
                Kunden anlegen oder verwalten
              </Link>
              .
            </p>
          )}
          {draft.status === "pending_review" &&
            selectedCustomerId &&
            !availableProperties.some(
              (property) => property.customerId === selectedCustomerId,
            ) && (
              <p className="mt-3 text-sm text-slate-600">
                Für diesen Kunden ist noch kein Einsatzort angelegt.{" "}
                <Link className="font-medium text-indigo-700 underline" href={`/properties?customerId=${encodeURIComponent(selectedCustomerId)}`}>
                  Einsatzort anlegen
                </Link>
                . Die Zuordnung zum Kunden kannst du auch ohne Einsatzort speichern.
              </p>
            )}

          {displayedMissingInformation.length > 0 && (
            <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-medium">Noch offen</p>
              <ul className="mt-1 list-inside list-disc">
                {displayedMissingInformation.map((item) => (
                  <li key={item}>{item === "Objekt muss geprüft und zugeordnet werden" ? "Einsatzort muss geprüft und zugeordnet werden" : item}</li>
                ))}
              </ul>
            </div>
          )}

          {draft.status === "pending_review" && (
            <div className="mt-5">
              <Button
                type="button"
                variant="secondary"
                onClick={saveAssignment}
                disabled={busy || Boolean(reviewForm) || Boolean(customerForm) || Boolean(propertyForm) || (!selectedCustomerId && !draft.customerId)}
              >
                Zuordnung speichern
              </Button>
            </div>
          )}
          {draft.status === "pending_review" &&
            draft.classification === "new_order" && (
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={approve}
                disabled={busy || Boolean(reviewForm) || Boolean(customerForm) || Boolean(propertyForm) || !selectedCustomerId}
              >
                Auftrag freigeben
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={reject}
                disabled={busy || Boolean(reviewForm) || Boolean(customerForm) || Boolean(propertyForm)}
              >
                Entwurf ablehnen
              </Button>
            </div>
          )}
          {draft.status === "pending_review" &&
            draft.classification !== "new_order" && (
              <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                Diese Nachricht ist kein neuer Auftrag. Ein Auftrag kann aus
                dieser Analyse nicht freigegeben werden.
                <Button
                  type="button"
                  variant="secondary"
                  onClick={reject}
                  disabled={busy || Boolean(reviewForm) || Boolean(customerForm) || Boolean(propertyForm)}
                  className="ml-3"
                >
                  Analyse schließen
                </Button>
              </p>
            )}
          {draft.status === "created" && draft.createdOrderId && (
            <Link
              href={`/orders/${draft.createdOrderId}`}
              className="mt-4 inline-block text-sm font-medium text-indigo-700 underline"
            >
              Erstellten Auftrag öffnen
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
