import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMailboxManagerContext } from "@/modules/email/microsoft-mailbox-auth";

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return jsonResponse({ error: "Ungültiger Anfrageursprung." }, 403);
  const context = await getMailboxManagerContext();
  if (!context.authorized) return jsonResponse({ error: "Nur Owner und Admins dürfen den Abruf verwalten." }, context.status);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonResponse({ error: "Ungültiges JSON." }, 400);
  }
  const parsed = z.object({ mailboxId: z.string().uuid(), enabled: z.boolean() }).strict().safeParse(input);
  if (!parsed.success) return jsonResponse({ error: "Ungültige Einstellungen für den Abruf." }, 400);

  const { data, error } = await createAdminClient().from("email_mailboxes")
    .update({ auto_sync_enabled: parsed.data.enabled, last_sync_error: null })
    .eq("organization_id", context.organizationId)
    .eq("id", parsed.data.mailboxId)
    .eq("provider", "microsoft_graph")
    .is("disconnected_at", null)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Could not change mailbox background sync", { code: error.code });
    return jsonResponse({ error: "Abruf konnte nicht geändert werden. Prüfe Migration 039." }, 503);
  }
  if (!data) return jsonResponse({ error: "Microsoft-Postfach ist nicht verbunden." }, 404);
  return jsonResponse({ enabled: parsed.data.enabled });
}
