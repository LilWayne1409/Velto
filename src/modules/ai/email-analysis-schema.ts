import { z } from "zod";

export const emailAnalysisSchema = z
  .object({
    classification: z.enum([
      "new_order",
      "reply",
      "customer_question",
      "invoice",
      "advertisement",
      "other",
    ]),
    customer_name: z.string().trim().min(1).max(200).nullable().default(null),
    customer_email: z.string().trim().email().max(254).nullable().default(null),
    contact_name: z.string().trim().min(1).max(200).nullable().default(null),
    customer_phone: z.string().trim().min(1).max(50).nullable().default(null),
    customer_address: z.string().trim().min(1).max(300).nullable().default(null),
    object_name: z.string().trim().min(1).max(200).nullable().default(null),
    object_address: z.string().trim().min(1).max(300).nullable().default(null),
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().min(1).max(10_000),
    priority: z.enum(["low", "normal", "high", "urgent"]),
    priority_reason: z.string().trim().min(1).max(500).nullable().default(null),
    priority_uncertain: z.boolean().nullable().default(null),
    missing_information: z.array(z.string().trim().min(1).max(200)).max(20),
    reply_draft: z.string().trim().min(1).max(5000).nullable().default(null),
    confidence: z.number().min(0).max(1),
    signals: z
      .object({
        explicit_order_intent: z.boolean(),
        conflicting_information: z.boolean(),
      })
      .strict(),
  })
  .strict()
  .superRefine((analysis, context) => {
    if (
      ["advertisement", "other"].includes(analysis.classification) &&
      analysis.reply_draft !== null
    ) {
      context.addIssue({
        code: "custom",
        path: ["reply_draft"],
        message: "Antwortentwürfe sind für diese Klassifizierung nicht zulässig.",
      });
    }
  });

export const externalEmailAnalysisSchema = emailAnalysisSchema.superRefine((analysis, context) => {
  if (analysis.priority_reason === null) {
    context.addIssue({
      code: "custom",
      path: ["priority_reason"],
      message: "Die Begründung der Priorität fehlt.",
    });
  }
  if (analysis.priority_uncertain === null) {
    context.addIssue({
      code: "custom",
      path: ["priority_uncertain"],
      message: "Die Angabe zur Unsicherheit der Priorität fehlt.",
    });
  }
});

export type EmailAnalysis = z.infer<typeof emailAnalysisSchema>;

export type EmailAnalysisInput = {
  subject: string;
  sender: string;
  body: string;
  isReply: boolean;
  customers: Array<{ id: string; name: string; email: string | null }>;
  properties: Array<{
    id: string;
    customerId: string;
    name: string;
    address: string | null;
  }>;
};

export interface EmailAnalysisProvider {
  readonly id: string;
  readonly model: string;
  analyze(input: EmailAnalysisInput): Promise<unknown>;
}
