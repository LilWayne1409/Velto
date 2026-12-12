export function formatDate(value: string | null | undefined, timezone = "Europe/Berlin") {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-");
    return `${day}.${month}.${year}`;
  }
  return new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: timezone,
  }).format(new Date(value));
}

export function formatDateTime(value: string | null | undefined, timezone = "Europe/Berlin") {
  if (!value) return "—";
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: timezone,
  }).format(new Date(value));
}

export function formatCurrency(
  value: number | null | undefined,
  currency = "EUR",
) {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency,
  }).format(value ?? 0);
}

