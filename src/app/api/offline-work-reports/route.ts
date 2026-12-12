import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { offlineWorkReportSchema } from "@/modules/work-reports/offline-schema";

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
    console.error("Could not verify offline report membership", {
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
    return jsonResponse({ error: "Der Offline-Bericht ist zu groß." }, 413);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return jsonResponse({ error: "Ungültige Anfrage." }, 400);
  }

  const parsed = offlineWorkReportSchema.safeParse(payload);
  if (!parsed.success) {
    return jsonResponse({ error: "Bitte prüfe die Offline-Berichtsdaten." }, 400);
  }

  const report = parsed.data;
  const { data: order, error: orderError } = await context.supabase
    .from("orders")
    .select("id")
    .eq("organization_id", context.organizationId)
    .eq("order_number", report.orderNumber)
    .eq("is_archived", false)
    .neq("status", "cancelled")
    .maybeSingle();

  if (orderError) {
    console.error("Could not verify offline report order", { code: orderError.code });
    return jsonResponse({ error: "Auftrag konnte nicht geprüft werden." }, 503);
  }
  if (!order) {
    return jsonResponse(
      { error: "Auftrag ist nicht verfügbar oder dir nicht zugewiesen. Entwurf bleibt lokal gespeichert." },
      409,
    );
  }

  const { data: existingReport, error: existingError } = await context.supabase
    .from("work_reports")
    .select("order_id,report_date,work_performed,used_material,result,open_items")
    .eq("id", report.id)
    .eq("organization_id", context.organizationId)
    .eq("employee_id", context.user.id)
    .maybeSingle();

  if (existingError) {
    console.error("Could not check offline report idempotency", {
      code: existingError.code,
    });
    return jsonResponse({ error: "Bericht konnte nicht abgeglichen werden." }, 503);
  }

  if (existingReport) {
    const sameReport =
      existingReport.order_id === order.id &&
      existingReport.report_date === report.reportDate &&
      existingReport.work_performed === report.workPerformed &&
      (existingReport.used_material ?? "") === report.usedMaterial &&
      (existingReport.result ?? "") === report.result &&
      (existingReport.open_items ?? "") === report.openItems;

    return sameReport
      ? jsonResponse({ synced: true, duplicate: true })
      : jsonResponse(
          { error: "Diese Entwurfs-ID gehört bereits zu einem anderen Bericht." },
          409,
        );
  }

  const { error: insertError } = await context.supabase.from("work_reports").insert({
    id: report.id,
    organization_id: context.organizationId,
    order_id: order.id,
    employee_id: context.user.id,
    report_date: report.reportDate,
    work_performed: report.workPerformed,
    used_material: report.usedMaterial || null,
    result: report.result || null,
    open_items: report.openItems || null,
    status: "submitted",
  });

  if (insertError) {
    console.error("Could not sync offline work report", { code: insertError.code });
    return jsonResponse(
      {
        error:
          insertError.code === "23505"
            ? "Bericht mit dieser Kennung existiert bereits. Entwurf bleibt lokal gespeichert."
            : "Arbeitsbericht konnte nicht synchronisiert werden.",
      },
      insertError.code === "23505" ? 409 : 503,
    );
  }

  return jsonResponse({ synced: true });
}
