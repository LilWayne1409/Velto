import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMailboxManagerContext } from "@/modules/email/microsoft-mailbox-auth";
import { readMailboxId } from "@/modules/email/mailbox-request";

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse({ error: "Ungültiger Anfrageursprung." }, 403);
  }

  const context = await getMailboxManagerContext();
  if (!context.authorized) {
    return jsonResponse(
      { error: "Bitte melde dich mit einem Owner- oder Admin-Konto an." },
      context.status,
    );
  }
  const mailboxId = await readMailboxId(request);
  if (!mailboxId) return jsonResponse({ error: "Ungültiges Postfach." }, 400);

  const { data, error } = await createAdminClient()
    .from("email_mailboxes")
    .update({
      access_token_ciphertext: null,
      refresh_token_ciphertext: null,
      disconnected_at: new Date().toISOString(),
      auto_sync_enabled: false,
      microsoft_sync_cursor: null,
      last_sync_error: null,
    })
    .eq("organization_id", context.organizationId)
    .eq("id", mailboxId)
    .eq("provider", "microsoft_graph")
    .is("disconnected_at", null)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Could not disconnect Microsoft mailbox", {
      code: error.code,
    });
    return jsonResponse({ error: "Postfach konnte nicht getrennt werden." }, 503);
  }
  if (!data) return jsonResponse({ error: "Postfach ist nicht verbunden." }, 404);

  return jsonResponse({ disconnected: true });
}
