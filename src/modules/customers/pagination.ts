export const CUSTOMER_PAGE_SIZE = 20;

export const customerPageKeys = [
  "propertiesPage",
  "ordersPage",
  "emailsPage",
  "reportsPage",
  "documentsPage",
  "photosPage",
] as const;

export type CustomerPageKey = (typeof customerPageKeys)[number];
export type CustomerPages = Record<CustomerPageKey, number>;

export function parseCustomerPages(params: Record<string, string | string[] | undefined>): CustomerPages | null {
  const pages = {} as CustomerPages;
  for (const key of customerPageKeys) {
    const value = params[key];
    if (value === undefined) {
      pages[key] = 1;
      continue;
    }
    if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
    const page = Number(value);
    if (!Number.isSafeInteger(page) || (page - 1) * CUSTOMER_PAGE_SIZE > 2147483626) return null;
    pages[key] = page;
  }
  return pages;
}

export function pageRange(page: number) {
  const start = (page - 1) * CUSTOMER_PAGE_SIZE;
  return { start, end: start + CUSTOMER_PAGE_SIZE };
}

export function customerPageHref(customerId: string, pages: CustomerPages, key: CustomerPageKey, page: number) {
  return recordPageHref(`/customers/${customerId}`, pages, key, page);
}

export function recordPageHref(basePath: string, pages: CustomerPages, key: CustomerPageKey, page: number) {
  const search = new URLSearchParams();
  for (const pageKey of customerPageKeys) {
    const number = pageKey === key ? page : pages[pageKey];
    if (number > 1) search.set(pageKey, String(number));
  }
  const query = search.toString();
  return `${basePath}${query ? `?${query}` : ""}#${key}`;
}
