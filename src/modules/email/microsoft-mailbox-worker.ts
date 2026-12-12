import { createClient } from "@supabase/supabase-js";
import { processMicrosoftMailboxQueue } from "./microsoft-mailbox-background.ts";
import { getMailboxTokenEncryptionKey, getMicrosoftOAuthConfig } from "./microsoft-mailbox-security.ts";

const config = getMicrosoftOAuthConfig();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!config || !url || !serviceKey) throw new Error("Mailbox worker configuration is incomplete.");
const key = getMailboxTokenEncryptionKey();
const client = createClient(url, serviceKey, { auth: { persistSession: false } });
const abort = new AbortController();
process.once("SIGINT", () => abort.abort());
process.once("SIGTERM", () => abort.abort());

while (!abort.signal.aborted) {
  try {
    const result = await processMicrosoftMailboxQueue(client, config, key);
    if (result.failed) console.error("Background mailbox synchronization failed for one or more accounts.");
  } catch {
    console.error("Mailbox worker could not process its queue; retrying.");
  }
  if (!abort.signal.aborted) {
    await new Promise<void>((resolve) => {
      const onAbort = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        abort.signal.removeEventListener("abort", onAbort);
        resolve();
      }, 30_000);
      abort.signal.addEventListener("abort", onAbort, { once: true });
    });
  }
}
