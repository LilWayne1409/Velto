import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { scheduleAutomaticEmailAnalysis } from "@/modules/ai/automatic-email-analysis";
import {
  createSupabaseInboundEmailStore,
  processInboundEmail,
} from "@/modules/email/inbound-processor";
import { getMailboxManagerContext } from "@/modules/email/microsoft-mailbox-auth";
import { readMailboxId } from "@/modules/email/mailbox-request";
import { listMicrosoftInboxPage, MicrosoftGraphRequestError } from "@/modules/email/microsoft-graph";
import {
  decryptMailboxSecret,
  encryptMailboxSecret,
  getMailboxTokenEncryptionKey,
  getMicrosoftOAuthConfig,
  isMicrosoftMailboxConfigured,
  refreshMicrosoftAccessToken,
} from "@/modules/email/microsoft-mailbox-security";
import {
  MicrosoftReauthorizationRequiredError,
  syncMicrosoftMailbox,
} from "@/modules/email/microsoft-mailbox-sync";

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
  if (!isMicrosoftMailboxConfigured()) {
    return jsonResponse({ error: "Microsoft OAuth ist nicht konfiguriert." }, 503);
  }
  const mailboxId = await readMailboxId(request);
  if (!mailboxId) return jsonResponse({ error: "Ungültiges Postfach." }, 400);

  const admin = createAdminClient();
  const { data: mailbox, error: lookupError } = await admin
    .from("email_mailboxes")
    .select(
      "id,mailbox_email,access_token_ciphertext,refresh_token_ciphertext,token_expires_at,microsoft_sync_cursor",
    )
    .eq("organization_id", context.organizationId)
    .eq("id", mailboxId)
    .eq("provider", "microsoft_graph")
    .is("disconnected_at", null)
    .maybeSingle();

  if (lookupError) {
    console.error("Could not load Microsoft mailbox connection", {
      code: lookupError.code,
    });
    return jsonResponse(
      { error: "Postfachverbindung konnte nicht geladen werden. Prüfe die Migrationen 012 und 037." },
      503,
    );
  }
  if (!mailbox) {
    return jsonResponse({ error: "Es ist kein Microsoft-Postfach verbunden." }, 404);
  }

  try {
    const key = getMailboxTokenEncryptionKey();
    let refreshTokenCiphertext = mailbox.refresh_token_ciphertext;
    const tokens = {
      accessToken: decryptMailboxSecret(
        mailbox.access_token_ciphertext,
        key,
      ),
      refreshToken: decryptMailboxSecret(
        mailbox.refresh_token_ciphertext,
        key,
      ),
      expiresAt: mailbox.token_expires_at,
    };
    const config = getMicrosoftOAuthConfig();
    if (!config) throw new Error("Microsoft OAuth configuration is incomplete.");

    const result = await syncMicrosoftMailbox(
      context.organizationId,
      tokens,
      mailbox.microsoft_sync_cursor,
      {
        refreshAccessToken: (refreshToken) =>
          refreshMicrosoftAccessToken(config, refreshToken),
        persistTokens: async (refreshed) => {
          const nextRefreshTokenCiphertext = encryptMailboxSecret(refreshed.refreshToken, key);
          const { data, error } = await admin
            .from("email_mailboxes")
            .update({
              access_token_ciphertext: encryptMailboxSecret(
                refreshed.accessToken,
                key,
              ),
              refresh_token_ciphertext: nextRefreshTokenCiphertext,
              token_expires_at: refreshed.expiresAt,
            })
            .eq("organization_id", context.organizationId)
            .eq("id", mailbox.id)
            .eq("refresh_token_ciphertext", refreshTokenCiphertext)
            .select("id")
            .maybeSingle();
          if (error || !data) {
            console.error("Could not rotate Microsoft mailbox tokens", {
              code: error?.code,
            });
            throw new Error("Could not persist refreshed Microsoft mailbox tokens.");
          }
          refreshTokenCiphertext = nextRefreshTokenCiphertext;
        },
        listInbox: (accessToken, cursor) => listMicrosoftInboxPage(accessToken, cursor),
        importEmail: async (email, organizationId) => {
          const imported = await processInboundEmail(
            createSupabaseInboundEmailStore(admin),
            "microsoft_graph",
            email,
            organizationId,
            mailbox.id,
          );
          scheduleAutomaticEmailAnalysis(
            imported.organizationId,
            imported.emailId,
          );
          return imported;
        },
        updateCursor: async (previous, cursor) => {
          let update = admin
            .from("email_mailboxes")
            .update({ last_synced_at: new Date().toISOString(), microsoft_sync_cursor: cursor, last_sync_error: null })
            .eq("organization_id", context.organizationId)
            .eq("id", mailbox.id)
            .eq("refresh_token_ciphertext", refreshTokenCiphertext);
          update = previous === null
            ? update.is("microsoft_sync_cursor", null)
            : update.eq("microsoft_sync_cursor", previous);
          const { data, error } = await update.select("id").maybeSingle();
          if (error || !data) {
            console.error("Could not update Microsoft mailbox sync timestamp", {
              code: error?.code,
            });
            throw new Error("Could not update Microsoft mailbox synchronization cursor.");
          }
        },
      },
    );

    return jsonResponse(result);
  } catch (error) {
    console.error("Microsoft mailbox sync failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    const message = error instanceof Error ? error.message : "";
    if (message.includes("unsupported attachment type")) {
      return jsonResponse({
        error:
          "Die letzten Nachrichten enthalten einen eingebetteten oder Referenzanhang. Diese Nachricht wurde nicht importiert.",
      }, 422);
    }
    if (message.includes("20 MB")) {
      return jsonResponse({
        error:
          "Die Anhangsgröße überschreitet das Limit von 20 MB. Die betroffenen Nachrichten wurden nicht importiert.",
      }, 413);
    }
    if (message.includes("response exceeds the allowed size")) {
      return jsonResponse({
        error:
          "Die Microsoft-Antwort überschreitet die erlaubte Größe. Die betroffenen Nachrichten wurden nicht importiert.",
      }, 413);
    }
    if (message.includes("attachment count limit")) {
      return jsonResponse({
        error: "Eine Nachricht enthält zu viele Anhänge und konnte nicht importiert werden.",
      }, 422);
    }
    if (error instanceof MicrosoftReauthorizationRequiredError) {
      return jsonResponse({
        error:
          "Der Microsoft-Zugriff ist abgelaufen oder wurde entzogen. Trenne das Postfach und verbinde es erneut.",
      }, 401);
    }
    if (error instanceof MicrosoftGraphRequestError && error.status === 410) {
      return jsonResponse({
        error: "Der Microsoft-Synchronisationsstand ist abgelaufen. Trenne das Postfach und verbinde es erneut.",
      }, 409);
    }
    return jsonResponse({
      error: "Postfach konnte nicht synchronisiert werden. Prüfe den Microsoft-Zugriff und versuche erneut.",
    }, 503);
  }
}
