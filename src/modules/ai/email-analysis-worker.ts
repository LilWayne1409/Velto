import nextEnv from "@next/env";
import { createAdminClient } from "../../lib/supabase/admin.ts";
import { processQueuedEmailAnalyses } from "./email-analysis-queue.ts";

nextEnv.loadEnvConfig(process.cwd());
const client = createAdminClient();
const abort = new AbortController();
process.once("SIGINT", () => abort.abort());
process.once("SIGTERM", () => abort.abort());

while (!abort.signal.aborted) {
  try {
    await processQueuedEmailAnalyses(client);
  } catch {
    console.error("AI worker could not process the queue; retrying.");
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
      }, 5_000);
      abort.signal.addEventListener("abort", onAbort, { once: true });
    });
  }
}
