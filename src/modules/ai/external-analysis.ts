import { externalEmailAnalysisSchema, type EmailAnalysisInput, type EmailAnalysisProvider } from "./email-analysis-schema.ts";

export class InvalidExternalAnalysisError extends Error {
  constructor() {
    super("Die externe Analyse entsprach nicht dem erwarteten Schema.");
    this.name = "InvalidExternalAnalysisError";
  }
}

export async function analyzeWithExternalProvider(
  input: EmailAnalysisInput,
  provider: EmailAnalysisProvider,
) {
  const response = await provider.analyze(input);
  const parsed = externalEmailAnalysisSchema.safeParse(response);
  if (!parsed.success) throw new InvalidExternalAnalysisError();
  return parsed.data;
}
