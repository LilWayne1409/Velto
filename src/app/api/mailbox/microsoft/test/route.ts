import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMailboxManagerContext } from "@/modules/email/microsoft-mailbox-auth";
import { readMailboxId } from "@/modules/email/mailbox-request";
import { testMicrosoftMailboxReadAccess } from "@/modules/email/microsoft-graph";
import {
  decryptMailboxSecret,
  encryptMailboxSecret,
  getMailboxTokenEncryptionKey,
  getMicrosoftOAuthConfig,
  isMicrosoftMailboxConfigured,
  refreshMicrosoftAccessToken,
} from "@/modules/email/microsoft-mailbox-security";
import { MicrosoftReauthorizationRequiredError, withMicrosoftAccessToken } from "@/modules/email/microsoft-mailbox-sync";

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return jsonResponse({ error: "Ungültiger Anfrageursprung." }, 403);
  const context = await getMailboxManagerContext();
  if (!context.authorized) return jsonResponse({ error: "Nur Owner und Admins dürfen die Verbindung prüfen." }, context.status);
  if (!isMicrosoftMailboxConfigured()) return jsonResponse({ error: "Microsoft OAuth ist nicht konfiguriert." }, 503);
  const mailboxId = await readMailboxId(request);
  if (!mailboxId) return jsonResponse({ error: "Ungültiges Postfach." }, 400);

  const admin = createAdminClient();
  const { data: mailbox, error } = await admin.from("email_mailboxes")
    .select("id,provider_user_id,access_token_ciphertext,refresh_token_ciphertext,token_expires_at")
    .eq("organization_id", context.organizationId)
    .eq("id", mailboxId)
    .eq("provider", "microsoft_graph")
    .is("disconnected_at", null)
    .maybeSingle();
  if (error) {
    console.error("Could not load mailbox for connection test", { code: error.code });
    return jsonResponse({ error: "Postfachverbindung konnte nicht geladen werden." }, 503);
  }
  if (!mailbox) return jsonResponse({ error: "Es ist kein Microsoft-Postfach verbunden." }, 404);

  try {
    const key = getMailboxTokenEncryptionKey();
    const config = getMicrosoftOAuthConfig();
    if (!config) throw new Error("Microsoft OAuth configuration is incomplete.");
    let refreshCiphertext = mailbox.refresh_token_ciphertext;
    const profile = await withMicrosoftAccessToken({
      accessToken: decryptMailboxSecret(mailbox.access_token_ciphertext, key),
      refreshToken: decryptMailboxSecret(refreshCiphertext, key),
      expiresAt: mailbox.token_expires_at,
    }, {
      refreshAccessToken: (refreshToken) => refreshMicrosoftAccessToken(config, refreshToken),
      persistTokens: async (tokens) => {
        const nextCiphertext = encryptMailboxSecret(tokens.refreshToken, key);
        const { data, error: updateError } = await admin.from("email_mailboxes")
          .update({
            access_token_ciphertext: encryptMailboxSecret(tokens.accessToken, key),
            refresh_token_ciphertext: nextCiphertext,
            token_expires_at: tokens.expiresAt,
          })
          .eq("organization_id", context.organizationId)
          .eq("id", mailbox.id)
          .eq("refresh_token_ciphertext", refreshCiphertext)
          .select("id")
          .maybeSingle();
        if (updateError || !data) throw new Error("Mailbox token update failed.");
        refreshCiphertext = nextCiphertext;
      },
    }, testMicrosoftMailboxReadAccess);
    if (profile.id !== mailbox.provider_user_id) {
      return jsonResponse({ error: "Das verbundene Microsoft-Konto stimmt nicht mit dem gespeicherten Postfach überein." }, 409);
    }
    return jsonResponse({ connected: true });
  } catch (testError) {
    console.error("Microsoft mailbox connection test failed", { error: testError instanceof Error ? testError.name : "UnknownError" });
    if (testError instanceof MicrosoftReauthorizationRequiredError) {
      return jsonResponse({ error: "Der Zugriff ist abgelaufen oder entzogen. Bitte verbinde das Postfach erneut." }, 401);
    }
    return jsonResponse({ error: "Die Verbindung konnte nicht geprüft werden." }, 503);
  }
}
