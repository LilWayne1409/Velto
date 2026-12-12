import { Buffer } from "node:buffer";
import { NextResponse } from "next/server";
import { scheduleAutomaticEmailAnalysis } from "@/modules/ai/automatic-email-analysis";
import { createClient } from "@/lib/supabase/server";
import {
  createSupabaseInboundEmailStore,
  InboundProcessingError,
  processInboundEmail,
} from "@/modules/email/inbound-processor";
import { MockInboundProvider } from "@/modules/email/providers/mock";

export const runtime = "nodejs";

const maxBodyBytes = 30 * 1024 * 1024;

async function readBoundedBody(request: Request) {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > maxBodyBytes) return null;

  const reader = request.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks).toString("utf8");
}

function jsonResponse(body: object, status: number) {
  return NextResponse.json(body, { status });
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return jsonResponse({ error: "Not found." }, 404);
  }

  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return jsonResponse(
      { error: "Supabase-URL und Anon-Key fehlen in .env.local." },
      503,
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonResponse(
      { error: "Bitte zuerst in Velto Scope anmelden." },
      401,
    );
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("organization_id,role:roles(key)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();

  if (membershipError) {
    console.error("Could not verify local mock email permissions", {
      code: membershipError.code,
    });
    return jsonResponse(
      { error: "Mitgliedschaft konnte nicht geprüft werden." },
      503,
    );
  }

  const role = (
    membership?.role as unknown as { key: string } | null
  )?.key;
  if (!membership || !["owner", "admin"].includes(role ?? "")) {
    return jsonResponse(
      { error: "Nur Owner und Admin dürfen lokale Test-E-Mails erzeugen." },
      403,
    );
  }

  const rawBody = await readBoundedBody(request);
  if (rawBody === null) {
    return jsonResponse(
      { error: "Die Testnachricht überschreitet das Limit von 30 MiB." },
      413,
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "Ungültiges JSON." }, 400);
  }

  const provider = new MockInboundProvider();
  if (!(await provider.verifyRequest(request, rawBody))) {
    return jsonResponse({ error: "Mock-Provider ist lokal deaktiviert." }, 404);
  }

  let email;
  try {
    email = provider.parsePayload(payload);
  } catch {
    return jsonResponse(
      {
        error:
          "Ungültige Test-E-Mail. Prüfe Absender, Empfänger und Anhangsformat.",
      },
      400,
    );
  }

  try {
    const result = await processInboundEmail(
      createSupabaseInboundEmailStore(supabase),
      provider.id,
      email,
    );
    scheduleAutomaticEmailAnalysis(result.organizationId, result.emailId);
    return jsonResponse(
      {
        accepted: true,
        duplicate: result.duplicate,
        emailId: result.emailId,
        attachmentCount: result.attachmentCount,
        quarantinedAttachmentCount: result.quarantinedAttachmentCount,
        threadMatched: result.threadMatched,
      },
      200,
    );
  } catch (error) {
    if (error instanceof InboundProcessingError) {
      return jsonResponse({ error: error.message }, error.httpStatus);
    }
    console.error("Local inbound email simulation failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return jsonResponse(
      { error: "Test-E-Mail konnte nicht verarbeitet werden." },
      503,
    );
  }
}
