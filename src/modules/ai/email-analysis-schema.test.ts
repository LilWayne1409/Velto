import test from "node:test";
import assert from "node:assert/strict";
import { emailAnalysisSchema } from "./email-analysis-schema.ts";
import { evaluateAutoCreateEligibility } from "./approval-policy.ts";
import { LocalRulesEmailAnalysisProvider } from "./providers/local-rules.ts";

const completeAnalysis = {
  classification: "new_order",
  customer_name: "Musterverwaltung",
  contact_name: "Max Mustermann",
  customer_phone: "030 12345678",
  customer_address: null,
  object_name: "Parkstraße 5",
  object_address: "Parkstraße 5",
  title: "Licht defekt",
  description: "Bitte die Beleuchtung prüfen.",
  priority: "normal",
  missing_information: [],
  confidence: 0.98,
  signals: {
    explicit_order_intent: true,
    conflicting_information: false,
  },
};

async function withNodeEnvironment(
  environment: string,
  run: () => Promise<void>,
) {
  const originalDescriptor = Object.getOwnPropertyDescriptor(
    process.env,
    "NODE_ENV",
  );
  Object.defineProperty(process.env, "NODE_ENV", {
    configurable: true,
    enumerable: true,
    value: environment,
    writable: true,
  });

  try {
    await run();
  } finally {
    if (originalDescriptor) {
      Object.defineProperty(process.env, "NODE_ENV", originalDescriptor);
    } else {
      Reflect.deleteProperty(process.env, "NODE_ENV");
    }
  }
}

test("structured email analysis rejects invalid classifications and confidence", () => {
  assert.equal(emailAnalysisSchema.safeParse(completeAnalysis).success, true);
  assert.equal(
    emailAnalysisSchema.safeParse({
      ...completeAnalysis,
      customer_email: "keine-adresse",
    }).success,
    false,
  );
  assert.equal(
    emailAnalysisSchema.safeParse({
      ...completeAnalysis,
      confidence: 1.4,
    }).success,
    false,
  );
  assert.equal(
    emailAnalysisSchema.safeParse({
      ...completeAnalysis,
      classification: "create_sql",
    }).success,
    false,
  );
  assert.equal(
    emailAnalysisSchema.safeParse({
      ...completeAnalysis,
      reply_draft: "x".repeat(5001),
    }).success,
    false,
  );
  assert.equal(
    emailAnalysisSchema.safeParse({
      ...completeAnalysis,
      classification: "advertisement",
      reply_draft: "Bitte antworten.",
    }).success,
    false,
  );
});

test("saved analyses from before signature extraction remain readable", () => {
  const legacyAnalysis = Object.fromEntries(
    Object.entries(completeAnalysis).filter(
      ([key]) =>
        !["contact_name", "customer_phone", "customer_address", "object_address"].includes(
          key,
        ),
    ),
  );

  assert.deepEqual(emailAnalysisSchema.parse(legacyAnalysis), {
    ...legacyAnalysis,
    customer_email: null,
    contact_name: null,
    customer_phone: null,
    customer_address: null,
    object_address: null,
    reply_draft: null,
    priority_reason: null,
    priority_uncertain: null,
  });
});

test("high confidence alone never enables automatic order creation", () => {
  const analysis = emailAnalysisSchema.parse(completeAnalysis);
  const baseEvidence = {
    providerId: "future-provider",
    analysis,
    matchedCustomerCount: 1,
    matchedPropertyCount: 1,
    customerAndPropertyBelongTogether: true,
    isAlreadyLinkedToOrder: false,
    autoCreateEnabled: true,
    confidenceThreshold: 0.95,
  };

  assert.equal(evaluateAutoCreateEligibility(baseEvidence).eligible, true);
  assert.equal(
    evaluateAutoCreateEligibility({
      ...baseEvidence,
      matchedPropertyCount: 2,
    }).eligible,
    false,
  );
  assert.equal(
    evaluateAutoCreateEligibility({
      ...baseEvidence,
      providerId: "mock-local",
    }).eligible,
    false,
  );
  assert.equal(
    evaluateAutoCreateEligibility({
      ...baseEvidence,
      autoCreateEnabled: false,
    }).eligible,
    false,
  );
  assert.equal(
    evaluateAutoCreateEligibility({
      ...baseEvidence,
      analysis: emailAnalysisSchema.parse({
        ...completeAnalysis,
        missing_information: ["Termin fehlt"],
      }),
    }).eligible,
    false,
  );
  assert.equal(
    evaluateAutoCreateEligibility({
      ...baseEvidence,
      analysis: emailAnalysisSchema.parse({
        ...completeAnalysis,
        signals: {
          explicit_order_intent: false,
          conflicting_information: true,
        },
      }),
    }).eligible,
    false,
  );
});

test("local rules provider validates output and treats replies as replies", async () => {
  await withNodeEnvironment("development", async () => {
    const provider = new LocalRulesEmailAnalysisProvider();
    const result = await provider.analyze({
      subject: "Re: Reparatur der Beleuchtung",
      sender: "kontakt@example.test",
      body: "Danke, der Termin passt.",
      isReply: true,
      customers: [],
      properties: [],
    });

    assert.equal(emailAnalysisSchema.safeParse(result).success, true);
    assert.equal(
      emailAnalysisSchema.parse(result).classification,
      "reply",
    );
    assert.ok(emailAnalysisSchema.parse(result).reply_draft);
    assert.equal(provider.id, "mock-local");
  });
});

test("local rules extracts company, contact, phone, and property address from an order email", async () => {
  await withNodeEnvironment("development", async () => {
    const result = await new LocalRulesEmailAnalysisProvider().analyze({
      subject: "Beleuchtung im Treppenhaus ausgefallen",
      sender: "max@example.test",
      body: [
        "Guten Tag,",
        "",
        "in unserem Objekt in der Musterstraße 12 ist die Beleuchtung im Treppenhaus seit heute Morgen ausgefallen.",
        "Wir bitten um eine zeitnahe Überprüfung und Reparatur.",
        "",
        "Vielen Dank!",
        "",
        "Freundliche Grüße",
        "",
        "Max Mustermann",
        "Muster Hausverwaltung",
        "Telefon: 030 12345678",
      ].join("\n"),
      isReply: false,
      customers: [],
      properties: [],
    });

    const analysis = emailAnalysisSchema.parse(result);
    assert.equal(analysis.classification, "new_order");
    assert.equal(analysis.customer_name, "Muster Hausverwaltung");
    assert.equal(analysis.contact_name, "Max Mustermann");
    assert.equal(analysis.customer_phone, "030 12345678");
    assert.equal(analysis.object_address, "Musterstraße 12");
    assert.ok(analysis.reply_draft);
    assert.equal(analysis.customer_address, null);
    assert.ok(
      !analysis.missing_information.includes(
        "Kunde nicht eindeutig zugeordnet",
      ),
    );
    assert.ok(
      !analysis.missing_information.includes(
        "Objekt nicht eindeutig zugeordnet",
      ),
    );
  });
});

test("local rules provider can be tested without an external provider", async () => {
  await withNodeEnvironment("production", async () => {
    const result = await new LocalRulesEmailAnalysisProvider().analyze({
      subject: "Beleuchtung ausgefallen",
      sender: "kontakt@example.test",
      body: "Bitte die Beleuchtung prüfen.",
      isReply: false,
      customers: [],
      properties: [],
    });

    assert.equal(emailAnalysisSchema.safeParse(result).success, true);
  });
});

test("local rules do not prepare a reply for advertisements", async () => {
  await withNodeEnvironment("development", async () => {
    const result = await new LocalRulesEmailAnalysisProvider().analyze({
      subject: "Sonderangebot: Rabatt",
      sender: "marketing@example.test",
      body: "Unser aktuelles Sonderangebot und Rabatt.",
      isReply: false,
      customers: [],
      properties: [],
    });

    const analysis = emailAnalysisSchema.parse(result);
    assert.equal(analysis.classification, "advertisement");
    assert.equal(analysis.reply_draft, null);
  });
});
