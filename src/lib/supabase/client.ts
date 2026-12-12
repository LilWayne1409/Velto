import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (
    !url ||
    !anonKey ||
    url.includes("your-project") ||
    anonKey.includes("your-anon-key")
  ) {
    throw new Error(
      "Supabase ist noch nicht konfiguriert. Lege NEXT_PUBLIC_SUPABASE_URL und NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local fest.",
    );
  }

  return createBrowserClient(
    url,
    anonKey,
  );
}

