import { regionSchema } from "./region-schema.ts";

type Region = { currency: "EUR" | "USD" | "GBP" | "CHF"; timezone: string };
type RegionStore = {
  getCurrency: (organizationId: string) => Promise<string | null>;
  isCurrencyDefaultReady: () => Promise<boolean>;
  update: (organizationId: string, region: Region) => Promise<boolean>;
};

export async function updateOrganizationRegion(
  role: string,
  organizationId: string,
  input: unknown,
  store: RegionStore,
): Promise<"saved" | "invalid" | "forbidden" | "migration" | "error"> {
  if (role !== "owner") return "forbidden";
  const parsed = regionSchema.safeParse(input);
  if (!parsed.success) return "invalid";

  const currentCurrency = await store.getCurrency(organizationId);
  if (currentCurrency === null) return "error";
  if (
    parsed.data.currency !== currentCurrency &&
    parsed.data.currency !== "EUR" &&
    !(await store.isCurrencyDefaultReady())
  ) return "migration";

  return (await store.update(organizationId, parsed.data)) ? "saved" : "error";
}
