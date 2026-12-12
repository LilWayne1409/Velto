import type { SupabaseClient } from "@supabase/supabase-js";

export const searchCategories = ["customers", "orders", "properties", "emails", "reports"] as const;
export type SearchCategory = (typeof searchCategories)[number];
export type SearchResult = { id: string; title: string; detail: string; href: string };
export type SearchPage = { results: SearchResult[]; hasMore: boolean };
export const searchLabels: Record<SearchCategory, string> = {
  customers: "Kunden",
  orders: "Aufträge",
  properties: "Einsatzorte",
  emails: "E-Mails",
  reports: "Arbeitsberichte",
};

const specs: Record<SearchCategory, { table: string; columns: string; fields: string[]; order: string }> = {
  customers: { table: "customers", columns: "id,name,customer_number,is_archived", fields: ["name", "customer_number", "contact_name", "email"], order: "created_at" },
  orders: { table: "orders", columns: "id,title,order_number,is_archived", fields: ["title", "order_number", "description"], order: "created_at" },
  properties: { table: "properties", columns: "id,name,address,is_archived", fields: ["name", "address", "on_site_contact"], order: "created_at" },
  emails: { table: "emails", columns: "id,subject,from_address,received_at", fields: ["subject", "from_address"], order: "received_at" },
  reports: { table: "work_reports", columns: "id,report_date,status", fields: ["findings", "work_performed", "used_material", "result", "open_items", "raw_notes"], order: "created_at" },
};

export function parseSearchInput(value: string | string[] | undefined) {
  if (value === undefined) return { query: "", error: "" };
  if (typeof value !== "string") return { query: "", error: "Bitte gib einen einzelnen Suchbegriff ein." };
  const query = value.trim();
  if (!query) return { query: "", error: "" };
  if (query.length < 2 || query.length > 100) return { query, error: "Der Suchbegriff muss 2 bis 100 Zeichen lang sein." };
  if (query.includes("*") || /[\u0000-\u001f\u007f]/.test(query)) return { query, error: "Sternchen und Steuerzeichen können nicht gesucht werden." };
  return { query, error: "" };
}

export function searchFilter(fields: readonly string[], query: string) {
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const escaped = pattern.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return fields.map((field) => `${field}.ilike."${escaped}"`).join(",");
}

export function parseSearchPage(value: string | string[] | undefined): number | null {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  const page = Number(value);
  return Number.isSafeInteger(page) && (page - 1) * 20 <= 2147483626 ? page : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function requiredText(value: unknown): string {
  if (typeof value !== "string" || !value) throw new Error("Ein Suchergebnis enthält unvollständige Daten.");
  return value;
}

function toResult(category: SearchCategory, row: Record<string, unknown>): SearchResult {
  const id = requiredText(row.id);
  const archived = row.is_archived === true ? " · Archiviert" : "";
  switch (category) {
    case "customers":
      return { id, title: requiredText(row.name), detail: `${text(row.customer_number)}${archived}`, href: `/customers/${id}` };
    case "orders":
      return { id, title: requiredText(row.title), detail: `${text(row.order_number)}${archived}`, href: `/orders/${id}` };
    case "properties":
      return { id, title: requiredText(row.name), detail: `${text(row.address)}${archived}`, href: `/properties/${id}` };
    case "emails":
      return { id, title: requiredText(row.subject), detail: text(row.from_address), href: `/inbox/${id}` };
    case "reports":
      return { id, title: "Arbeitsbericht", detail: text(row.report_date), href: `/work-reports/${id}` };
  }
}

export async function searchCategory(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  role: string,
  category: SearchCategory,
  query: string,
  page: number,
  pageSize: number,
): Promise<SearchPage> {
  const spec = specs[category];
  const start = (page - 1) * pageSize;
  let request = supabase.from(spec.table).select(spec.columns)
    .eq("organization_id", organizationId)
    .or(searchFilter(spec.fields, query))
    .order(spec.order, { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + pageSize);
  if (category === "reports" && role !== "owner" && role !== "admin") {
    request = request.eq("employee_id", userId);
  }
  const { data, error } = await request.overrideTypes<Record<string, unknown>[], { merge: false }>();
  if (error || !data) {
    console.error("Could not search dashboard records", { category, code: error?.code });
    throw new Error(`Die Suche in „${searchLabels[category]}“ konnte nicht geladen werden.`);
  }
  return {
    results: data.slice(0, pageSize).map((row) => toResult(category, row)),
    hasMore: data.length > pageSize,
  };
}
