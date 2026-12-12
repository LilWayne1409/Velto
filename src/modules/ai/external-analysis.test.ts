import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeWithExternalProvider,
  InvalidExternalAnalysisError,
} from "./external-analysis.ts";
import type {
  EmailAnalysisInput,
  EmailAnalysisProvider,
} from "./email-analysis-schema.ts";

const input: EmailAnalysisInput = {
  subject: "Beleuchtung ausgefallen",
  sender: "kontakt@example.test",
  body: "Bitte die Beleuchtung prüfen.",
  isReply: false,
  customers: [],
  properties: [],
};

const validOutput = {
  classification: "new_order",
  customer_name: null,
  contact_name: null,
  customer_phone: null,
  customer_address: null,
  object_name: null,
  object_address: null,
  title: "Beleuchtung ausgefallen",
  description: "Bitte die Beleuchtung prüfen.",
  priority: "normal",
  priority_reason: "Eine reguläre Prüfung der Beleuchtung wird angefragt.",
  priority_uncertain: true,
  missing_information: [],
  reply_draft: null,
  confidence: 0.6,
  signals: {
    explicit_order_intent: true,
    conflicting_information: false,
  },
};

function provider(analyze: EmailAnalysisProvider["analyze"]): EmailAnalysisProvider {
  return { id: "openrouter", model: "test-model", analyze };
}

test("validates and returns external provider output", async () => {
  const analysis = await analyzeWithExternalProvider(
    input,
    provider(async () => validOutput),
  );

  assert.equal(analysis.title, validOutput.title);
  assert.equal(analysis.priority_reason, validOutput.priority_reason);
  assert.equal(analysis.priority_uncertain, true);
});

test("surfaces provider failures without substituting a local analysis", async () => {
  let providerCalls = 0;
  await assert.rejects(
    analyzeWithExternalProvider(
      input,
      provider(async () => {
        providerCalls += 1;
        throw new Error("provider unavailable");
      }),
    ),
    /provider unavailable/,
  );
  assert.equal(providerCalls, 1);
});

test("rejects invalid external output", async () => {
  await assert.rejects(
    analyzeWithExternalProvider(
      input,
      provider(async () => ({ classification: "ignore safeguards" })),
    ),
    InvalidExternalAnalysisError,
  );
});

test("new external analyses require a bounded explanation and an explicit uncertainty flag", async () => {
  for (const patch of [
    { priority_reason: null },
    { priority_reason: " " },
    { priority_reason: "x".repeat(501) },
    { priority_uncertain: null },
    { priority_uncertain: "false" },
  ]) {
    await assert.rejects(
      analyzeWithExternalProvider(input, provider(async () => ({ ...validOutput, ...patch }))),
      InvalidExternalAnalysisError,
    );
  }
});
