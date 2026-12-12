import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { offlineOrderRequestSchema } from "@/modules/orders/offline-request-schema";

const maxRequestBytes = 16 * 1024;

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function readBoundedBody(request: Request) {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > maxRequestBytes) return null;

  const reader = request.body?.getReader();
  if (!reader) return "";

  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxRequestBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(decoder.decode(value, { stream: true }));
  }
  chunks.push(decoder.decode());
  return chunks.join("");
}

async function getContext() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { response: jsonResponse({ error: "Bitte zuerst anmelden." }, 401) };
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();

  if (membershipError) {
    console.error("Could not verify offline order request membership", {
      code: membershipError.code,
    });
    return {
      response: jsonResponse({ error: "Mitgliedschaft konnte nicht geprüft werden." }, 503),
    };
  }

  if (!membership) {
    return {
      response: jsonResponse({ error: "Kein aktiver Unternehmenszugang." }, 403),
    };
  }

  return { supabase, user, organizationId: membership.organization_id };
}

function isSameRequest(
  existing: {
    title: string;
    description: string;
    customer_name: string;
    property_address: string;
    contact_name: string;
    contact_phone: string;
    contact_email: string;
    requested_date: string | null;
    priority: string;
  },
  request: ReturnType<typeof offlineOrderRequestSchema.parse>,
) {
  return (
    existing.title === request.title &&
    existing.description === request.description &&
    existing.customer_name === request.customerName &&
    existing.property_address === request.propertyAddress &&
    existing.contact_name === request.contactName &&
    existing.contact_phone === request.contactPhone &&
    existing.contact_email === request.contactEmail &&
    (existing.requested_date ?? "") === request.requestedDate &&
    existing.priority === request.priority
  );
}

function missingMigration(errorCode: string | undefined) {
  return errorCode === "42P01" || errorCode === "PGRST205";
}

export async function GET() {
  const context = await getContext();
  if ("response" in context) return context.response;

  return jsonResponse({ userId: context.user.id });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse({ error: "Ungültiger Anfrageursprung." }, 403);
  }

  const context = await getContext();
  if ("response" in context) return context.response;

  const body = await readBoundedBody(request);
  if (body === null) {
    return jsonResponse({ error: "Die Offline-Auftragsanfrage ist zu groß." }, 413);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return jsonResponse({ error: "Ungültige Anfrage." }, 400);
  }

  const parsed = offlineOrderRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return jsonResponse({ error: "Bitte prüfe die Offline-Auftragsdaten." }, 400);
  }

  const offlineRequest = parsed.data;
  const { data: existingRequest, error: lookupError } = await context.supabase
    .from("offline_order_requests")
    .select(
      "id,requester_id,title,description,customer_name,property_address,contact_name,contact_phone,contact_email,requested_date,priority",
    )
    .eq("id", offlineRequest.id)
    .eq("organization_id", context.organizationId)
    .maybeSingle();

  if (lookupError) {
    console.error("Could not check offline order request idempotency", {
      code: lookupError.code,
    });
    return jsonResponse({
      error: missingMigration(lookupError.code)
        ? "Die Offline-Auftragsanfragen fehlen noch. Führe Migration 011_offline_order_requests.sql aus."
        : "Anfrage konnte nicht abgeglichen werden.",
    }, 503);
  }

  if (existingRequest) {
    if (
      existingRequest.requester_id === context.user.id &&
      isSameRequest(existingRequest, offlineRequest)
    ) {
      return jsonResponse({ synced: true, duplicate: true });
    }
    return jsonResponse(
      { error: "Diese Entwurfs-ID gehört bereits zu einer anderen Anfrage." },
      409,
    );
  }

  const { error: insertError } = await context.supabase
    .from("offline_order_requests")
    .insert({
      id: offlineRequest.id,
      organization_id: context.organizationId,
      requester_id: context.user.id,
      title: offlineRequest.title,
      description: offlineRequest.description,
      customer_name: offlineRequest.customerName,
      property_address: offlineRequest.propertyAddress,
      contact_name: offlineRequest.contactName,
      contact_phone: offlineRequest.contactPhone,
      contact_email: offlineRequest.contactEmail,
      requested_date: offlineRequest.requestedDate || null,
      priority: offlineRequest.priority,
    });

  if (insertError?.code === "23505") {
    const { data: duplicate, error: duplicateError } = await context.supabase
      .from("offline_order_requests")
      .select(
        "id,requester_id,title,description,customer_name,property_address,contact_name,contact_phone,contact_email,requested_date,priority",
      )
      .eq("id", offlineRequest.id)
      .eq("organization_id", context.organizationId)
      .maybeSingle();

    if (
      !duplicateError &&
      duplicate?.requester_id === context.user.id &&
      isSameRequest(duplicate, offlineRequest)
    ) {
      return jsonResponse({ synced: true, duplicate: true });
    }
  }

  if (insertError) {
    console.error("Could not sync offline order request", { code: insertError.code });
    return jsonResponse({
      error: missingMigration(insertError.code)
        ? "Die Offline-Auftragsanfragen fehlen noch. Führe Migration 011_offline_order_requests.sql aus."
        : "Offline-Auftragsanfrage konnte nicht synchronisiert werden.",
    }, 503);
  }

  return jsonResponse({ synced: true });
}
