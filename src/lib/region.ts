import type { createClient } from "@/lib/supabase/server";
import { isValidTimezone } from "@/lib/region-schema";

export async function getOrganizationTimezone(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
) {
  const { data, error } = await supabase
    .from("organizations")
    .select("timezone")
    .eq("id", organizationId)
    .maybeSingle();
  if (error || !data?.timezone) {
    console.error("Could not load organization timezone", { code: error?.code });
    throw new Error("Die Zeitzone des Unternehmens konnte nicht geladen werden.");
  }
  if (!isValidTimezone(data.timezone)) {
    throw new Error("Die gespeicherte Zeitzone des Unternehmens ist ungültig. Bitte korrigiere sie in den Einstellungen.");
  }
  return data.timezone;
}

export async function isOrderCurrencyDefaultAvailable(
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  const { data, error } = await supabase.rpc("organization_order_currency_ready");
  if (error?.code === "PGRST202" || error?.code === "42883") return false;
  if (error) {
    console.error("Could not verify order currency configuration", { code: error.code });
    throw new Error("Die Währungskonfiguration konnte nicht geprüft werden.");
  }
  return data === true;
}
