import { createClient } from "@supabase/supabase-js";

export class SupabaseAdminConfigurationError extends Error {
  constructor() {
    super("Die serverseitige Supabase-Konfiguration ist unvollständig (Service-Role-Key fehlt).");
    this.name = "SupabaseAdminConfigurationError";
  }
}

export function createAdminClient() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new SupabaseAdminConfigurationError();
  }

  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

