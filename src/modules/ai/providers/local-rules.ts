import type {
  EmailAnalysisInput,
  EmailAnalysisProvider,
} from "../email-analysis-schema.ts";

const orderIntentPattern =
  /\b(bit(te|ten)?|reparatur|reparieren|defekt|ausfall|wartung|prüfen|pruefen|kontrollieren|kaputt|gebrochen|leck|störung|stoerung|serviceauftrag|auftrag)\b/i;
const urgentPattern =
  /\b(dringend|notfall|gefahr|wasserrohrbruch|stromausfall|sofort)\b/i;
const highPriorityPattern = /\b(heute|dringlich|zeitnah|schnellstmöglich)\b/i;
const invoicePattern = /\b(rechnung|rechnungskopie|invoice|zahlungserinnerung)\b/i;
const advertisementPattern =
  /\b(newsletter|sonderangebot|rabatt|werbung|marketing|unsubscribe|abmelden)\b/i;
const questionPattern = /\b(frage|rückfrage|rueckfrage|wann|wie lange|können sie|koennen sie)\b/i;
const companyPattern =
  /\b(hausverwaltung|verwaltung|immobilien|gmbh|ag|ug|gbr|kg|service|facility|betrieb|gesellschaft)\b/i;
const personNamePattern =
  /^\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+){1,3}$/u;
const addressPattern =
  /\b[\p{L}][\p{L}.'’-]*(?:straße|strasse|str\.?|weg|allee|platz|gasse|ring|damm|ufer)\s+\d+[a-zA-Z]?(?:\s*,?\s*\d{5}\s+[\p{Lu}][\p{L}-]+)?/giu;
const signoffPattern =
  /^(?:freundliche grüße|mit freundlichen grüßen|viele grüße|beste grüße|herzliche grüße|kind regards|best regards)[,!.\s]*$/i;

function normalized(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("de-DE")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSignature(body: string) {
  const lines = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  let signoffIndex = -1;

  for (let index = 0; index < lines.length; index += 1) {
    if (signoffPattern.test(lines[index])) {
      signoffIndex = index;
    }
  }

  const signatureLines =
    signoffIndex >= 0 ? lines.slice(signoffIndex + 1, signoffIndex + 9) : lines.slice(-8);
  let companyIndex = -1;
  for (let index = signatureLines.length - 1; index >= 0; index -= 1) {
    if (companyPattern.test(signatureLines[index])) {
      companyIndex = index;
      break;
    }
  }

  const customerName =
    companyIndex >= 0 ? signatureLines[companyIndex].slice(0, 200) : null;
  const contactName =
    companyIndex >= 0
      ? signatureLines
          .slice(0, companyIndex)
          .reverse()
          .find((line) => personNamePattern.test(line)) ?? null
      : signatureLines
          .slice()
          .reverse()
          .find((line) => personNamePattern.test(line)) ?? null;

  const phoneLine = signatureLines.find((line) =>
    /\b(telefon|tel\.?|mobil|handy|phone)\b/i.test(line),
  );
  const phoneMatch = phoneLine?.match(
    /(?:telefon|tel\.?|mobil|handy|phone)\s*[:：]?\s*([+\d][\d\s()./-]{5,}\d)/i,
  );

  return {
    customerName,
    contactName,
    customerPhone: phoneMatch?.[1]?.trim() ?? null,
    signatureStart: signoffIndex >= 0 ? lines.slice(0, signoffIndex).join("\n").length : -1,
  };
}

function extractAddress(body: string, signatureStart: number) {
  const match = addressPattern.exec(body);
  addressPattern.lastIndex = 0;
  if (!match || match.index === undefined) {
    return { customerAddress: null, objectAddress: null };
  }

  const address = match[0].trim();
  const before = body.slice(Math.max(0, match.index - 100), match.index);
  const isPropertyAddress =
    /\b(objekt|liegenschaft|standort|gebäude|anlage)\b/i.test(before) ||
    (signatureStart >= 0 && match.index < signatureStart);

  return isPropertyAddress
    ? { customerAddress: null, objectAddress: address }
    : { customerAddress: address, objectAddress: null };
}

export class LocalRulesEmailAnalysisProvider
  implements EmailAnalysisProvider
{
  readonly id = "mock-local";
  readonly model = "deterministic-rules-v1";

  async analyze(input: EmailAnalysisInput) {
    const body = input.body.trim().slice(0, 10_000);
    const searchableText = normalized(`${input.subject} ${body}`);
    const signature = extractSignature(body);
    const address = extractAddress(body, signature.signatureStart);
    const isInvoice = invoicePattern.test(searchableText);
    const isAdvertisement = advertisementPattern.test(searchableText);
    const explicitOrderIntent =
      !input.isReply && orderIntentPattern.test(searchableText);

    let classification: "new_order" | "reply" | "customer_question" | "invoice" | "advertisement" | "other";
    if (input.isReply) classification = "reply";
    else if (isInvoice) classification = "invoice";
    else if (isAdvertisement) classification = "advertisement";
    else if (explicitOrderIntent) classification = "new_order";
    else if (questionPattern.test(searchableText)) {
      classification = "customer_question";
    } else {
      classification = "other";
    }

    const sender = normalized(input.sender);
    const matchingCustomers = input.customers.filter(
      (customer) =>
        customer.email !== null && normalized(customer.email) === sender,
    );
    const matchingProperties = input.properties.filter((property) =>
      searchableText.includes(normalized(property.name)),
    );
    const customer =
      matchingCustomers.length === 1 ? matchingCustomers[0] : null;
    const property =
      matchingProperties.length === 1 ? matchingProperties[0] : null;
    const hasCustomerIdentity = Boolean(customer || signature.customerName);
    const hasObjectIdentity = Boolean(property || address.objectAddress);
    const title =
      input.subject.trim().slice(0, 200) ||
      body.split(/[.!?\r\n]/, 1)[0]?.trim().slice(0, 200) ||
      "E-Mail-Anfrage";
    const missingInformation: string[] = [];

    if (!hasCustomerIdentity) {
      missingInformation.push("Kunde nicht eindeutig zugeordnet");
    }
    if (!hasObjectIdentity) {
      missingInformation.push("Objekt nicht eindeutig zugeordnet");
    }
    if (
      !/\b(heute|morgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|\d{1,2}\.\d{1,2}\.)\b/i.test(
        searchableText,
      )
    ) {
      missingInformation.push("Gewünschter Termin fehlt");
    }

    const completeOrderSignal =
      classification === "new_order" &&
      explicitOrderIntent &&
      hasCustomerIdentity &&
      hasObjectIdentity &&
      missingInformation.length === 0;
    const confidence =
      classification === "new_order"
        ? completeOrderSignal
          ? 0.96
          : hasCustomerIdentity && explicitOrderIntent
            ? 0.78
            : 0.58
        : 0.7;

    return {
      classification,
      customer_name: customer?.name ?? signature.customerName,
      contact_name: signature.contactName,
      customer_phone: signature.customerPhone,
      customer_address: address.customerAddress,
      object_name: property?.name ?? address.objectAddress,
      object_address: address.objectAddress,
      title,
      description: body || title,
      priority: urgentPattern.test(searchableText)
        ? "urgent"
        : highPriorityPattern.test(searchableText)
          ? "high"
          : "normal",
      missing_information: missingInformation,
      reply_draft: ["new_order", "reply", "customer_question", "invoice"].includes(
        classification,
      )
        ? [
            "Vielen Dank für Ihre Nachricht.",
            "Wir haben Ihr Anliegen erhalten und prüfen die Angaben.",
            "Sie erhalten eine Rückmeldung, sobald die Prüfung abgeschlossen ist.",
          ].join("\n\n")
        : null,
      confidence,
      signals: {
        explicit_order_intent: explicitOrderIntent,
        conflicting_information:
          matchingCustomers.length > 1 || matchingProperties.length > 1,
      },
    };
  }
}
