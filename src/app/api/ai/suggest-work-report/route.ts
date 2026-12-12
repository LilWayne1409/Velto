import { NextResponse } from "next/server";
import { getApiManagerContext } from "@/lib/auth/api-manager";
import {
  ExternalAiConfigurationError,
  ExternalAiProviderError,
  ExternalAiResponseError,
  getOpenAiCompatibleProviderConfig,
} from "@/modules/ai/providers/openai-compatible";
import { reportAssistantRequestSchema, suggestWorkReport } from "@/modules/ai/work-report-assistant";

export const runtime = "nodejs";
const maxBytes = 48 * 1024;

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function readBody(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let total = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return jsonResponse({ error: "Ungültiger Anfrageursprung." }, 403);
  }
  const context = await getApiManagerContext();
  if ("response" in context) return context.response;
  const body = await readBody(request);
  if (body === null) return jsonResponse({ error: "Die Anfrage ist zu groß." }, 413);
  let raw: unknown;
  try { raw = JSON.parse(body); } catch { return jsonResponse({ error: "Ungültiges JSON." }, 400); }
  const parsed = reportAssistantRequestSchema.safeParse(raw);
  if (!parsed.success) return jsonResponse({ error: "Bitte gib 3 bis 5000 Zeichen ein und bestätige die Übermittlung." }, 400);

  const { data: organization, error } = await context.supabase.from("organizations")
    .select("external_work_report_ai_consent").eq("id", context.organizationId).maybeSingle();
  if (error || !organization) {
    console.error("Could not verify work report AI consent", { code: error?.code });
    return jsonResponse({ error: error?.code === "42703" || error?.code === "PGRST204"
      ? "Für diese Funktion fehlt Migration 030_work_report_ai_consent.sql."
      : "Die Organisationsfreigabe konnte nicht geprüft werden." }, 503);
  }
  if (!organization.external_work_report_ai_consent) {
    return jsonResponse({ error: "Die Organisationsfreigabe für Berichtsnotizen fehlt." }, 403);
  }

  try {
    const config = getOpenAiCompatibleProviderConfig();
    const suggestion = await suggestWorkReport(parsed.data, true, config);
    return jsonResponse({ suggestion });
  } catch (failure) {
    if (failure instanceof ExternalAiConfigurationError) return jsonResponse({ error: failure.message }, 503);
    if (failure instanceof ExternalAiProviderError || failure instanceof ExternalAiResponseError) {
      console.error("Work report AI request failed", { code: failure.code });
      return jsonResponse({ error: failure.message }, 502);
    }
    console.error("Work report AI request failed", { code: "unexpected_error" });
    return jsonResponse({ error: "Der Vorschlag konnte nicht erstellt werden." }, 503);
  }
}
