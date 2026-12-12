import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseInboundEmailStore, processInboundEmail } from "./inbound-processor.ts";
import { listMicrosoftInboxPage } from "./microsoft-graph.ts";
import {
  decryptMailboxSecret,
  encryptMailboxSecret,
  getMailboxTokenEncryptionKey,
  refreshMicrosoftAccessToken,
  type MicrosoftOAuthConfig,
} from "./microsoft-mailbox-security.ts";
import { MicrosoftReauthorizationRequiredError, syncMicrosoftMailbox } from "./microsoft-mailbox-sync.ts";

type Mailbox = {
  id: string;
  organization_id: string;
  access_token_ciphertext: string;
  refresh_token_ciphertext: string;
  token_expires_at: string;
  microsoft_sync_cursor: string | null;
};

async function syncOne(
  client: SupabaseClient,
  mailbox: Mailbox,
  config: MicrosoftOAuthConfig,
  key: ReturnType<typeof getMailboxTokenEncryptionKey>,
  fetcher: typeof fetch,
) {
  let refreshCiphertext = mailbox.refresh_token_ciphertext;
  const tokens = {
    accessToken: decryptMailboxSecret(mailbox.access_token_ciphertext, key),
    refreshToken: decryptMailboxSecret(refreshCiphertext, key),
    expiresAt: mailbox.token_expires_at,
  };
  await syncMicrosoftMailbox(mailbox.organization_id, tokens, mailbox.microsoft_sync_cursor, {
    refreshAccessToken: (refreshToken) => refreshMicrosoftAccessToken(config, refreshToken, fetcher),
    persistTokens: async (refreshed) => {
      const nextCiphertext = encryptMailboxSecret(refreshed.refreshToken, key);
      const { data, error } = await client.from("email_mailboxes")
        .update({
          access_token_ciphertext: encryptMailboxSecret(refreshed.accessToken, key),
          refresh_token_ciphertext: nextCiphertext,
          token_expires_at: refreshed.expiresAt,
        })
        .eq("id", mailbox.id)
        .eq("organization_id", mailbox.organization_id)
        .eq("auto_sync_enabled", true)
        .eq("refresh_token_ciphertext", refreshCiphertext)
        .select("id")
        .maybeSingle();
      if (error || !data) throw new Error("Could not persist mailbox tokens.");
      refreshCiphertext = nextCiphertext;
      mailbox.refresh_token_ciphertext = nextCiphertext;
    },
    listInbox: (accessToken, cursor) => listMicrosoftInboxPage(accessToken, cursor, fetcher),
    importEmail: (email, organizationId) => processInboundEmail(
      createSupabaseInboundEmailStore(client), "microsoft_graph", email, organizationId, mailbox.id,
    ),
    updateCursor: async (previous, cursor) => {
      let update = client.from("email_mailboxes")
        .update({ microsoft_sync_cursor: cursor, last_synced_at: new Date().toISOString(), last_sync_error: null })
        .eq("id", mailbox.id)
        .eq("organization_id", mailbox.organization_id)
        .eq("auto_sync_enabled", true)
        .eq("refresh_token_ciphertext", refreshCiphertext);
      update = previous === null
        ? update.is("microsoft_sync_cursor", null)
        : update.eq("microsoft_sync_cursor", previous);
      const { data, error } = await update.select("id").maybeSingle();
      if (error || !data) throw new Error("Could not persist mailbox cursor.");
    },
  });
}

export async function processMicrosoftMailboxQueue(
  client: SupabaseClient,
  config: MicrosoftOAuthConfig,
  key: ReturnType<typeof getMailboxTokenEncryptionKey>,
  fetcher: typeof fetch = fetch,
) {
  const pageSize = 100;
  let offset = 0;
  let processed = 0;
  let failed = 0;
  while (true) {
    const { data, error } = await client.from("email_mailboxes")
      .select("id,organization_id,access_token_ciphertext,refresh_token_ciphertext,token_expires_at,microsoft_sync_cursor")
      .eq("provider", "microsoft_graph")
      .eq("auto_sync_enabled", true)
      .is("disconnected_at", null)
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error || !data) throw new Error("Could not load background mailboxes.");
    for (const mailbox of data) {
      try {
        await syncOne(client, mailbox, config, key, fetcher);
        processed += 1;
      } catch (syncError) {
        failed += 1;
        const code = syncError instanceof MicrosoftReauthorizationRequiredError
          ? "reauthorization_required"
          : "sync_failed";
        const { error: updateError } = await client.from("email_mailboxes")
          .update({ last_sync_error: code })
          .eq("id", mailbox.id)
          .eq("organization_id", mailbox.organization_id)
          .eq("auto_sync_enabled", true)
          .eq("refresh_token_ciphertext", mailbox.refresh_token_ciphertext);
        if (updateError) console.error("Could not store mailbox sync error", { code: updateError.code });
      }
    }
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return { processed, failed };
}
