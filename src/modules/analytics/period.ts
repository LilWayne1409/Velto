export const periods = ["7d", "30d", "6m", "1y", "all"] as const;
export type AnalyticsPeriod = (typeof periods)[number];
export const periodLabels: Record<AnalyticsPeriod, string> = {
  "7d": "Letzte 7 Tage", "30d": "Letzte 30 Tage", "6m": "Letzte 6 Monate",
  "1y": "Letztes Jahr", all: "Gesamter Zeitraum",
};

function subtractMonths(date: Date, months: number) {
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - months, 1));
  const maxDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(date.getUTCDate(), maxDay));
  first.setUTCHours(date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds());
  return first;
}

export function analyticsRange(period: AnalyticsPeriod, now: Date) {
  const end = now.toISOString();
  if (period === "all") return { start: null, end, previousStart: null };
  const start = period === "7d" || period === "30d"
    ? new Date(now.getTime() - (period === "7d" ? 7 : 30) * 86_400_000)
    : subtractMonths(now, period === "6m" ? 6 : 12);
  return {
    start: start.toISOString(),
    end,
    previousStart: new Date(start.getTime() - (now.getTime() - start.getTime())).toISOString(),
  };
}

export function analyticsBuckets(start: string, end: string, count = 6) {
  const from = Date.parse(start);
  const until = Date.parse(end);
  if (!Number.isFinite(from) || !Number.isFinite(until) || from >= until) return [];
  return Array.from({ length: count }, (_, index) => ({
    start: new Date(from + Math.floor((until - from) * index / count)).toISOString(),
    end: new Date(from + Math.floor((until - from) * (index + 1) / count)).toISOString(),
  }));
}

export function orderTimelineBuckets(start: string, end: string, period: AnalyticsPeriod) {
  const duration = Date.parse(end) - Date.parse(start);
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const day = 86_400_000;
  const count = period === "7d" ? 7 : period === "30d" ? 30 :
    period === "6m" ? 6 : period === "1y" ? 12 :
      duration <= 30 * day ? Math.ceil(duration / day) :
        Math.min(24, Math.ceil(duration / (30.4375 * day)));
  return analyticsBuckets(start, end, count);
}

export function organizationToday(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: "year" | "month" | "day") => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function timeEstimate(count: number, manual: string, remaining: string) {
  if (!manual && !remaining) return { state: "missing" } as const;
  if (!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(manual) || !/^\d{1,3}(?:[.,]\d{1,2})?$/.test(remaining)) {
    return { state: "invalid" } as const;
  }
  const before = Number(manual.replace(",", "."));
  const after = Number(remaining.replace(",", "."));
  if (before > 480 || after > 480) return { state: "invalid" } as const;
  return { state: "valid", before, after, minutes: count * (before - after) } as const;
}
