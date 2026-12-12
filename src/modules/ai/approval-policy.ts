import type { EmailAnalysis } from "./email-analysis-schema.ts";

export type ApprovalEvidence = {
  providerId: string;
  analysis: EmailAnalysis;
  matchedCustomerCount: number;
  matchedPropertyCount: number;
  customerAndPropertyBelongTogether: boolean;
  isAlreadyLinkedToOrder: boolean;
  autoCreateEnabled: boolean;
  confidenceThreshold: number;
};

export function evaluateAutoCreateEligibility(evidence: ApprovalEvidence) {
  const checks = {
    providerSupportsAutomation: evidence.providerId !== "mock-local",
    featureEnabled: evidence.autoCreateEnabled,
    newOrderClassification: evidence.analysis.classification === "new_order",
    explicitOrderIntent: evidence.analysis.signals.explicit_order_intent,
    customerUnique: evidence.matchedCustomerCount === 1,
    propertyUnique: evidence.matchedPropertyCount === 1,
    customerAndPropertyBelongTogether:
      evidence.customerAndPropertyBelongTogether,
    noMissingInformation: evidence.analysis.missing_information.length === 0,
    noConflicts: !evidence.analysis.signals.conflicting_information,
    confidenceAboveThreshold:
      evidence.analysis.confidence >= evidence.confidenceThreshold,
    notAlreadyLinked: !evidence.isAlreadyLinkedToOrder,
  };

  return {
    eligible: Object.values(checks).every(Boolean),
    checks,
  };
}
