import { z } from "zod";

export const supportedCurrencies = ["EUR", "USD", "GBP", "CHF"] as const;
export const supportedTimezones = [
  "Europe/Berlin",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "UTC",
] as const;

export const regionSchema = z.object({
  currency: z.enum(supportedCurrencies),
  timezone: z.enum(supportedTimezones),
});

export function isValidTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("de-DE", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
