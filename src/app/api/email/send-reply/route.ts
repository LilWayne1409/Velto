import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiManagerContext } from "@/lib/auth/api-manager";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  MicrosoftGraphRequestError,
  MicrosoftReplySendError,
  sendMicrosoftReply,
  verifyMicrosoftReplySource,
} from "@/modules/email/microsoft-graph";
import {
  decryptMailboxSecret,
  encryptMailboxSecret,
  getMailboxTokenEncryptionKey,
  getMicrosoftOAuthConfig,
  isMicrosoftMailboxConfigured,
  refreshMicrosoftAccessToken,
} from "@/modules/email/microsoft-mailbox-security";
import { sendApprovedReply } from "@/modules/email/outbound-reply";

export const runtime = "nodejs";

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse({ error: "Ungültiger Anfrageursprung." }, 403);
  }
  const context = await getApiManagerContext();
  if ("response" in context) return context.response;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return jsonResponse({ error: "Ungültiges JSON." }, 400);
  }
  const parsed = z.object({ replyDraftId: z.string().uuid(), mailboxId: z.string().uuid().optional() }).strict().safeParse(input);
  if (!parsed.success) return jsonResponse({ error: "Ungültiger Antwortentwurf." }, 400);
  if (!isMicrosoftMailboxConfigured()) {
    return jsonResponse({ error: "Microsoft-Postfach ist nicht konfiguriert." }, 503);
  }

  const { data: reply, error: replyError } = await context.supabase
    .from("email_reply_drafts")
    .select("id,email_id,body,status,approved_by,approved_at")
    .eq("organization_id", context.organizationId)
    .eq("id", parsed.data.replyDraftId)
    .maybeSingle();
  if (replyError) {
    console.error("Could not load approved reply", { code: replyError.code });
    return jsonResponse({ error: "Antwort konnte nicht geladen werden." }, 503);
  }
  if (!reply || reply.status !== "approved" || !reply.approved_by || !reply.approved_at) {
    return jsonResponse({ error: "Antwort ist nicht freigegeben oder nicht verfügbar." }, 403);
  }

  const { data: email, error: emailError } = await context.supabase
    .from("emails")
    .select("id,provider,provider_message_id,message_id,from_address,subject,mailbox_id")
    .eq("organization_id", context.organizationId)
    .eq("id", reply.email_id)
    .maybeSingle();
  if (emailError) {
    console.error("Could not load reply source", { code: emailError.code });
    return jsonResponse({ error: "Ursprüngliche E-Mail konnte nicht geladen werden." }, 503);
  }
  if (!email || email.provider !== "microsoft_graph") {
    return jsonResponse({ error: "Für diese E-Mail ist kein unterstütztes Versandpostfach verfügbar." }, 409);
  }

  const admin = createAdminClient();
  if (email.mailbox_id && parsed.data.mailboxId && email.mailbox_id !== parsed.data.mailboxId) {
    return jsonResponse({ error: "Die E-Mail gehört zu einem anderen Postfach." }, 403);
  }
  const selectedMailboxId = email.mailbox_id ?? parsed.data.mailboxId;
  let mailboxQuery = admin.from("email_mailboxes")
    .select("id,access_token_ciphertext,refresh_token_ciphertext,token_expires_at")
    .eq("organization_id", context.organizationId)
    .eq("provider", "microsoft_graph")
    .is("disconnected_at", null);
  if (selectedMailboxId) mailboxQuery = mailboxQuery.eq("id", selectedMailboxId);
  const { data: mailbox, error: mailboxError } = await mailboxQuery.maybeSingle();
  if (mailboxError) {
    if (mailboxError.code === "PGRST116") {
      return jsonResponse({ error: "Bitte wähle das Postfach der ursprünglichen E-Mail aus." }, 409);
    }
    console.error("Could not load reply mailbox", { code: mailboxError.code });
    return jsonResponse({ error: "Postfach konnte nicht geladen werden." }, 503);
  }
  if (!mailbox) return jsonResponse({ error: "Microsoft-Postfach ist nicht verbunden." }, 409);

  let accessToken: string;
  try {
    const key = getMailboxTokenEncryptionKey();
    const config = getMicrosoftOAuthConfig();
    if (!config) throw new Error("Microsoft OAuth configuration is incomplete.");
    accessToken = decryptMailboxSecret(mailbox.access_token_ciphertext, key);
    let refreshCiphertext = mailbox.refresh_token_ciphertext;
    const refresh = async () => {
      const tokens = await refreshMicrosoftAccessToken(config, decryptMailboxSecret(refreshCiphertext, key));
      const nextCiphertext = encryptMailboxSecret(tokens.refreshToken, key);
      const { data, error } = await admin.from("email_mailboxes")
        .update({
          access_token_ciphertext: encryptMailboxSecret(tokens.accessToken, key),
          refresh_token_ciphertext: nextCiphertext,
          token_expires_at: tokens.expiresAt,
        })
        .eq("id", mailbox.id)
        .eq("organization_id", context.organizationId)
        .eq("refresh_token_ciphertext", refreshCiphertext)
        .select("id")
        .maybeSingle();
      if (error || !data) throw new Error("Mailbox token update failed.");
      refreshCiphertext = nextCiphertext;
      accessToken = tokens.accessToken;
    };
    const expiry = Date.parse(mailbox.token_expires_at);
    if (!Number.isFinite(expiry) || expiry <= Date.now() + 120_000) await refresh();
    try {
      await verifyMicrosoftReplySource(accessToken, email.provider_message_id, email.from_address, email.message_id);
    } catch (error) {
      if (!(error instanceof MicrosoftGraphRequestError) || error.status !== 401) throw error;
      await refresh();
      await verifyMicrosoftReplySource(accessToken, email.provider_message_id, email.from_address, email.message_id);
    }
  } catch (error) {
    console.error("Could not verify Microsoft reply source", { error: error instanceof Error ? error.name : "UnknownError" });
    return jsonResponse({
      error: "Postfach oder Antwortadresse konnte nicht geprüft werden. Prüfe die Verbindung und verbinde sie gegebenenfalls erneut.",
    }, 409);
  }

  const { data: deliveryId, error: reservationError } = await context.supabase.rpc(
    "reserve_microsoft_reply_delivery",
    { p_reply_id: reply.id, p_mailbox_id: mailbox.id },
  );
  if (reservationError || typeof deliveryId !== "string") {
    console.error("Could not reserve reply delivery", { code: reservationError?.code });
    if (reservationError?.code === "23505") {
      return jsonResponse({ error: "Antwort bereits versendet oder Versandstatus unklar. Bitte prüfe den Gesendet-Ordner." }, 409);
    }
    return jsonResponse({ error: "Versand konnte nicht vorbereitet werden. Prüfe Migration 038 und deine Berechtigung." }, 503);
  }

  let status: "accepted" | "failed" | "uncertain" = "accepted";
  let errorCode: string | null = null;
  try {
    await sendApprovedReply(
      { status: "approved", approvedBy: reply.approved_by, approvedAt: reply.approved_at },
      {
        id: "microsoft_graph",
        async send(message) {
          await sendMicrosoftReply(accessToken, email.provider_message_id, message.text);
          return { providerMessageId: null };
        },
      },
      { to: email.from_address, subject: email.subject, text: reply.body, inReplyTo: email.message_id },
    );
  } catch (error) {
    if (error instanceof MicrosoftReplySendError && error.confirmedFailure) {
      status = "failed";
      errorCode = `microsoft_${error.status}`;
    } else {
      status = "uncertain";
      errorCode = "delivery_unconfirmed";
    }
  }
  const { data: saved, error: saveError } = await admin.from("email_reply_deliveries")
    .update({ status, error_code: errorCode })
    .eq("id", deliveryId)
    .eq("organization_id", context.organizationId)
    .eq("status", "sending")
    .select("id")
    .maybeSingle();
  revalidatePath(`/inbox/${email.id}`);
  if (saveError || !saved) {
    console.error("Could not record reply delivery outcome", { code: saveError?.code });
    return jsonResponse({ error: "Versandstatus unklar. Prüfe den Gesendet-Ordner, bevor du erneut sendest." }, 503);
  }
  if (status === "uncertain") {
    return jsonResponse({ error: "Versandstatus unklar. Prüfe den Gesendet-Ordner; ein erneuter Versand ist gesperrt." }, 503);
  }
  if (status === "failed") {
    return jsonResponse({ error: "Microsoft hat den Versand abgelehnt. Prüfe die Mail.Send-Berechtigung und die Verbindung." }, 502);
  }
  return jsonResponse({ status: "accepted" });
}
