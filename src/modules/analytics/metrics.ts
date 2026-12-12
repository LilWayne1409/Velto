import type { createClient } from "@/lib/supabase/server";
import { analyticsRange, orderTimelineBuckets, organizationToday, type AnalyticsPeriod } from "./period.ts";

type Client = Awaited<ReturnType<typeof createClient>>;
type Range = { start: string | null; end: string };

async function exactCount(name: string, query: PromiseLike<{ count: number | null; error: { code?: string } | null }>) {
  const result = await query;
  if (result.error || result.count === null) {
    console.error("Could not load analytics metric", { metric: name, code: result.error?.code });
    throw new Error("Die Analytics-Daten konnten nicht vollständig geladen werden.");
  }
  return result.count;
}

type Bucket = { start: string; end: string; created: number; completed: number };

function addToTimeline(buckets: Bucket[], timestamp: string, field: "created" | "completed") {
  const time = Date.parse(timestamp);
  if (!Number.isFinite(time)) throw new Error("Die Auftragsentwicklung enthält einen ungültigen Zeitpunkt.");
  let low = 0;
  let high = buckets.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (time < Date.parse(buckets[mid].end)) high = mid;
    else low = mid + 1;
  }
  if (!buckets[low] || time < Date.parse(buckets[low].start)) {
    throw new Error("Ein Auftrag liegt außerhalb des ausgewählten Zeitraums.");
  }
  buckets[low][field]++;
}

async function orderTimeline(db: Client, org: string, range: Range, period: AnalyticsPeriod) {
  let start = range.start;
  if (!start) {
    const [firstCreated, firstCompleted] = await Promise.all([
      db.from("orders").select("created_at").eq("organization_id", org).lt("created_at", range.end).order("created_at").limit(1).maybeSingle(),
      db.from("orders").select("completed_at").eq("organization_id", org).eq("status", "completed").not("completed_at", "is", null).lt("completed_at", range.end).order("completed_at").limit(1).maybeSingle(),
    ]);
    if (firstCreated.error || firstCompleted.error) {
      console.error("Could not load analytics chart range", { code: firstCreated.error?.code ?? firstCompleted.error?.code });
      throw new Error("Die Auftragsentwicklung konnte nicht geladen werden.");
    }
    const first = [firstCreated.data?.created_at, firstCompleted.data?.completed_at].filter((value): value is string => Boolean(value));
    if (first.some((value) => !Number.isFinite(Date.parse(value)))) throw new Error("Die Auftragsentwicklung enthält einen ungültigen Zeitpunkt.");
    if (first.length) start = new Date(Math.min(...first.map(Date.parse))).toISOString();
  }
  const buckets: Bucket[] = start ? orderTimelineBuckets(start, range.end, period).map((bucket) => ({ ...bucket, created: 0, completed: 0 })) : [];
  if (!buckets.length) return { timeline: buckets, leadTime: { hours: null, samples: 0, invalid: 0 } };

  const createdCounts = async () => {
    let cursor: string | null = null;
    while (true) {
      let query = db.from("orders").select("id,created_at")
        .eq("organization_id", org).order("id").limit(500).lt("created_at", range.end);
      if (range.start) query = query.gte("created_at", range.start);
      if (cursor) query = query.gt("id", cursor);
      const { data, error } = await query;
      if (error || !data) {
        console.error("Could not load order timeline", { code: error?.code });
        throw new Error("Die Auftragsentwicklung konnte nicht vollständig geladen werden.");
      }
      if (!data.length) break;
      for (const order of data) addToTimeline(buckets, order.created_at, "created");
      const next = data[data.length - 1].id;
      if (cursor && next <= cursor) throw new Error("Die Auftragsentwicklung konnte nicht vollständig geladen werden.");
      cursor = next;
    }
  };
  const completedCounts = async () => {
    let cursor: string | null = null;
    let total = 0;
    let samples = 0;
    let invalid = 0;
    while (true) {
      let query = db.from("orders").select("id,created_at,completed_at")
          .eq("organization_id", org).eq("status", "completed").not("completed_at", "is", null)
          .order("id").limit(500).lt("completed_at", range.end);
      if (range.start) query = query.gte("completed_at", range.start);
      if (cursor) query = query.gt("id", cursor);
      const { data, error } = await query;
      if (error || !data) {
        console.error("Could not load order lead times", { code: error?.code });
        throw new Error("Die Auftragsdurchlaufzeit konnte nicht vollständig berechnet werden.");
      }
      if (!data.length) break;
      for (const order of data) {
        addToTimeline(buckets, order.completed_at, "completed");
        const duration = Date.parse(order.completed_at) - Date.parse(order.created_at);
        if (!Number.isFinite(duration) || duration < 0) invalid++;
        else { total += duration; samples++; }
      }
      const next = data[data.length - 1].id;
      if (cursor && next <= cursor) throw new Error("Die Auftragsdurchlaufzeit konnte nicht vollständig berechnet werden.");
      cursor = next;
    }
    return { hours: samples ? total / samples / 3_600_000 : null, samples, invalid };
  };
  const [, leadTime] = await Promise.all([createdCounts(), completedCounts()]);
  return { timeline: buckets, leadTime };
}

export async function loadAnalytics(db: Client, org: string, timezone: string, period: AnalyticsPeriod, now: Date) {
  const range = analyticsRange(period, now);
  const previous = range.start && range.previousStart ? { start: range.previousStart, end: range.start } : null;
  const today = organizationToday(now, timezone);
  const ordersCreated = (r: Range) => {
    const q = db.from("orders").select("id", { count: "exact", head: true }).eq("organization_id", org).lt("created_at", r.end);
    return r.start ? q.gte("created_at", r.start) : q;
  };
  const ordersCompleted = (r: Range) => {
    const q = db.from("orders").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("status", "completed").lt("completed_at", r.end);
    return r.start ? q.gte("completed_at", r.start) : q;
  };
  const emails = (r: Range) => {
    const q = db.from("emails").select("id", { count: "exact", head: true }).eq("organization_id", org).lt("received_at", r.end);
    return r.start ? q.gte("received_at", r.start) : q;
  };
  const requests = (r: Range) => {
    const q = db.from("emails").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("classification", "new_order").lt("received_at", r.end);
    return r.start ? q.gte("received_at", r.start) : q;
  };
  const analyzed = (r: Range) => {
    const q = db.from("emails").select("id,analysis:ai_runs!ai_runs_organization_email_fkey!inner(id)", { count: "exact", head: true })
      .eq("organization_id", org).eq("analysis.organization_id", org).eq("analysis.status", "completed").lt("received_at", r.end);
    return r.start ? q.gte("received_at", r.start) : q;
  };
  const replies = (r: Range) => {
    const q = db.from("ai_runs").select("id", { count: "exact", head: true })
      .eq("organization_id", org).eq("status", "completed").not("output_json->>reply_draft", "is", null).lt("created_at", r.end);
    return r.start ? q.gte("created_at", r.start) : q;
  };
  const reports = (r: Range) => {
    const q = db.from("work_reports").select("id", { count: "exact", head: true })
      .eq("organization_id", org).in("status", ["submitted", "approved"]).lt("created_at", r.end);
    return r.start ? q.gte("created_at", r.start) : q;
  };
  const activities = (r: Range) => {
    const q = db.from("order_activities").select("id", { count: "exact", head: true }).eq("organization_id", org).lt("created_at", r.end);
    return r.start ? q.gte("created_at", r.start) : q;
  };
  const previousCount = (name: string, build: (r: Range) => PromiseLike<{ count: number | null; error: { code?: string } | null }>) =>
    previous ? exactCount(name, build(previous)) : Promise.resolve(null);

  const statusCount = (status: "new" | "in_progress" | "completed" | "overdue") => {
    let q = db.from("orders").select("id", { count: "exact", head: true })
      .eq("organization_id", org).eq("is_archived", false).lt("created_at", range.end);
    if (range.start) q = q.gte("created_at", range.start);
    if (status === "overdue") return q.in("status", ["new", "in_progress"]).lt("requested_date", today);
    q = q.eq("status", status);
    return status === "completed" ? q : q.or(`requested_date.is.null,requested_date.gte.${today}`);
  };
  const [created, completed, open, overdue, statusNew, statusInProgress, statusCompleted, statusOverdue, received, orderRequests, analyzedEmails, replySuggestions, submittedReports, activityCount,
    previousCreated, previousCompleted, previousReceived, previousAnalyzed, previousReplies, previousReports, previousActivities, orderChart] = await Promise.all([
    exactCount("created orders", ordersCreated(range)),
    exactCount("completed orders", ordersCompleted(range)),
    exactCount("open orders", db.from("orders").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("is_archived", false).in("status", ["new", "in_progress"])),
    exactCount("overdue orders", db.from("orders").select("id", { count: "exact", head: true }).eq("organization_id", org).eq("is_archived", false).in("status", ["new", "in_progress"]).lt("requested_date", today)),
    exactCount("new non-overdue orders", statusCount("new")),
    exactCount("in-progress non-overdue orders", statusCount("in_progress")),
    exactCount("currently completed orders", statusCount("completed")),
    exactCount("overdue orders in period", statusCount("overdue")),
    exactCount("received emails", emails(range)),
    exactCount("order inquiries", requests(range)),
    exactCount("analyzed emails", analyzed(range)),
    exactCount("reply suggestions", replies(range)),
    exactCount("submitted reports", reports(range)),
    exactCount("order activities", activities(range)),
    previousCount("previous created orders", ordersCreated),
    previousCount("previous completed orders", ordersCompleted),
    previousCount("previous received emails", emails),
    previousCount("previous analyzed emails", analyzed),
    previousCount("previous reply suggestions", replies),
    previousCount("previous reports", reports),
    previousCount("previous activities", activities),
    orderTimeline(db, org, range, period),
  ]);
  return {
    range, created, completed, open, overdue, received, orderRequests, analyzedEmails, replySuggestions, submittedReports, activityCount,
    previous: { created: previousCreated, completed: previousCompleted, received: previousReceived, analyzed: previousAnalyzed, replies: previousReplies, reports: previousReports, activities: previousActivities },
    leadTime: orderChart.leadTime, timeline: orderChart.timeline,
    orderStatus: { new: statusNew, inProgress: statusInProgress, completed: statusCompleted, overdue: statusOverdue },
  };
}
