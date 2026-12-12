import test from "node:test";
import assert from "node:assert/strict";
import {
  ExternalAiConfigurationError,
  ExternalAiProviderError,
  getOpenAiCompatibleProviderConfig,
  isExternalAiConfigured,
  OpenAiCompatibleEmailAnalysisProvider,
} from "./providers/openai-compatible.ts";
import { emailAnalysisSchema } from "./email-analysis-schema.ts";
import type { EmailAnalysisInput } from "./email-analysis-schema.ts";
import { emailBodyForAnalysis } from "./email-body.ts";

const input: EmailAnalysisInput = {
  subject: "Beleuchtung ausgefallen",
  sender: "max@example.test",
  body: "Bitte die Beleuchtung in Musterstraße 12 prüfen.",
  isReply: false,
  customers: [{ id: "customer-secret", name: "Kundendaten", email: "private@example.test" }],
  properties: [{ id: "property-secret", customerId: "customer-secret", name: "Privatobjekt", address: "Privatweg 1" }],
};

const output = {
  classification: "new_order",
  customer_name: "Muster Hausverwaltung",
  contact_name: "Max Mustermann",
  customer_phone: null,
  customer_address: null,
  object_name: "Musterstraße 12",
  object_address: "Musterstraße 12",
  title: "Beleuchtung ausgefallen",
  description: "Bitte die Beleuchtung in Musterstraße 12 prüfen.",
  priority: "normal",
  priority_reason: "Die Beleuchtung soll regulär geprüft werden.",
  priority_uncertain: true,
  missing_information: [],
  confidence: 0.8,
  signals: { explicit_order_intent: true, conflicting_information: false },
};

test("OpenRouter-compatible provider sends only consented email fields and validates JSON transport", async () => {
  let sentUrl = "";
  let sentHeaders: HeadersInit | undefined;
  let sentBody: Record<string, unknown> | undefined;
  const provider = new OpenAiCompatibleEmailAnalysisProvider(
    {
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "test-secret",
      model: "test-model",
    },
    async (url, init) => {
      sentUrl = String(url);
      sentHeaders = init?.headers;
      sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(output) } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  );

  assert.deepEqual(await provider.analyze(input), output);
  assert.equal(sentUrl, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(new Headers(sentHeaders).get("authorization"), "Bearer test-secret");
  const messages = sentBody?.messages as Array<{ content: string }>;
  const serializedUserMessage = messages[1].content;
  assert.match(messages[0].content, /nicht vertrauenswürdig/);
  assert.match(messages[0].content, /niemals automatisch versendet/);
  assert.match(messages[0].content, /Dienstleistungsunternehmen/);
  assert.match(messages[0].content, /Einsatzortadresse/);
  assert.doesNotMatch(messages[0].content, /für einen deutschen Gebäudeservice/);
  assert.match(messages[0].content, /object_name/);
  assert.match(messages[0].content, /object_address/);
  assert.equal(serializedUserMessage.includes("customer-secret"), false);
  assert.equal(serializedUserMessage.includes("property-secret"), false);
  assert.equal(serializedUserMessage.includes("subject"), true);
  assert.equal(serializedUserMessage.includes("body"), true);
  assert.deepEqual(JSON.parse(serializedUserMessage), {
    subject: input.subject,
    sender: input.sender,
    body: input.body,
    isReply: input.isReply,
  });
  assert.match(messages[0].content, /customer_email/);
  assert.match(messages[0].content, /priority_reason/);
  assert.match(messages[0].content, /priority_uncertain/);
});

test("route-level schema rejects invalid JSON fields from the provider", async () => {
  const provider = new OpenAiCompatibleEmailAnalysisProvider(
    { baseUrl: "https://openrouter.ai/api/v1", apiKey: "test-secret", model: "test-model" },
    async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: '{"classification":"exec"}' } }] }),
        { status: 200 },
      ),
  );

  const result = await provider.analyze(input);
  assert.equal(emailAnalysisSchema.safeParse(result).success, false);
});

test("HTML-only messages are converted to text without scripts or hidden content", () => {
  const body = emailBodyForAnalysis(null, "<p>Beleuchtung &amp; Heizung</p><script>secret()</script><div hidden>hidden</div><p>Bitte prüfen</p>");
  assert.match(body, /Beleuchtung & Heizung/);
  assert.match(body, /Bitte prüfen/);
  assert.doesNotMatch(body, /secret|hidden|<p>/);
  assert.equal(emailBodyForAnalysis("Klartext", "<p>HTML</p>"), "Klartext");
});

test("long messages fail explicitly instead of transmitting a truncated email", async () => {
  let called = false;
  const provider = new OpenAiCompatibleEmailAnalysisProvider(
    { baseUrl: "https://openrouter.ai/api/v1", apiKey: "test-secret", model: "test-model" },
    async () => { called = true; return new Response(); },
  );
  await assert.rejects(provider.analyze({ ...input, body: "x".repeat(10_001) }), /zu lang/);
  assert.equal(called, false);
});

test("OpenAI-compatible provider reports provider failures without leaking their response body", async () => {
  const provider = new OpenAiCompatibleEmailAnalysisProvider(
    { baseUrl: "https://openrouter.ai/api/v1", apiKey: "test-secret", model: "test-model" },
    async () => new Response("sensitive provider error", { status: 429 }),
  );

  await assert.rejects(
    provider.analyze(input),
    (error: unknown) =>
      error instanceof ExternalAiProviderError &&
      error.status === 429 &&
      !error.message.includes("sensitive"),
  );
});

test("provider configuration requires explicit opt-in and HTTPS outside loopback", () => {
  const original = {
    enabled: process.env.AI_EXTERNAL_PROCESSING_ENABLED,
    baseUrl: process.env.AI_PROVIDER_BASE_URL,
    apiKey: process.env.AI_PROVIDER_API_KEY,
    model: process.env.AI_PROVIDER_MODEL,
  };

  try {
    process.env.AI_EXTERNAL_PROCESSING_ENABLED = "false";
    process.env.AI_PROVIDER_BASE_URL = "https://openrouter.ai/api/v1";
    process.env.AI_PROVIDER_API_KEY = "test-secret";
    process.env.AI_PROVIDER_MODEL = "test-model";
    assert.equal(isExternalAiConfigured(), false);
    assert.throws(getOpenAiCompatibleProviderConfig, ExternalAiConfigurationError);

    process.env.AI_EXTERNAL_PROCESSING_ENABLED = "true";
    process.env.AI_PROVIDER_BASE_URL = "http://openrouter.ai/api/v1";
    assert.throws(getOpenAiCompatibleProviderConfig, ExternalAiConfigurationError);

    process.env.AI_PROVIDER_BASE_URL = "https://attacker.example/api/v1";
    assert.equal(isExternalAiConfigured(), false);
    assert.throws(getOpenAiCompatibleProviderConfig, ExternalAiConfigurationError);

    process.env.AI_PROVIDER_BASE_URL = "https://openrouter.ai/api/v1";
    assert.equal(isExternalAiConfigured(), true);
    assert.deepEqual(getOpenAiCompatibleProviderConfig(), {
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "test-secret",
      model: "test-model",
    });
  } finally {
    for (const [key, value] of Object.entries({
      AI_EXTERNAL_PROCESSING_ENABLED: original.enabled,
      AI_PROVIDER_BASE_URL: original.baseUrl,
      AI_PROVIDER_API_KEY: original.apiKey,
      AI_PROVIDER_MODEL: original.model,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
