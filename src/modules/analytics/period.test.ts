import test from "node:test";
import assert from "node:assert/strict";
import { analyticsBuckets, analyticsRange, orderTimelineBuckets, organizationToday, timeEstimate } from "./period.ts";

test("rolling periods have a preceding interval of the same length and clamp month ends", () => {
  const now = new Date("2026-03-31T12:00:00.000Z");
  assert.deepEqual(analyticsRange("7d", now), {
    start: "2026-03-24T12:00:00.000Z", end: now.toISOString(), previousStart: "2026-03-17T12:00:00.000Z",
  });
  assert.equal(analyticsRange("6m", now).start, "2025-09-30T12:00:00.000Z");
  assert.equal(analyticsRange("1y", new Date("2024-02-29T12:00:00.000Z")).start, "2023-02-28T12:00:00.000Z");
  assert.equal(analyticsRange("all", now).previousStart, null);
});

test("chart ranges cover the selected interval without gaps", () => {
  const buckets = analyticsBuckets("2026-01-01T00:00:00.000Z", "2026-02-01T00:00:00.000Z");
  assert.equal(buckets.length, 6);
  assert.equal(buckets[0].start, "2026-01-01T00:00:00.000Z");
  assert.equal(buckets[5].end, "2026-02-01T00:00:00.000Z");
  for (let i = 1; i < buckets.length; i++) assert.equal(buckets[i - 1].end, buckets[i].start);
});

test("order chart uses daily, monthly-scale and bounded all-time intervals", () => {
  const end = "2026-12-06T12:00:00.000Z";
  for (const [period, expected] of [["7d", 7], ["30d", 30], ["6m", 6], ["1y", 12]] as const) {
    const range = analyticsRange(period, new Date(end));
    const buckets = orderTimelineBuckets(range.start!, end, period);
    assert.equal(buckets.length, expected);
    assert.equal(buckets[0].start, range.start);
    assert.equal(buckets.at(-1)?.end, end);
    for (let i = 1; i < buckets.length; i++) assert.equal(buckets[i - 1].end, buckets[i].start);
  }
  assert.equal(orderTimelineBuckets("2026-12-01T12:00:00.000Z", end, "all").length, 5);
  assert.equal(orderTimelineBuckets("2010-01-01T00:00:00.000Z", end, "all").length, 24);
});

test("overdue date uses the organization's timezone", () => {
  const now = new Date("2026-01-01T00:30:00Z");
  assert.equal(organizationToday(now, "America/New_York"), "2025-12-31");
  assert.equal(organizationToday(now, "Europe/Berlin"), "2026-01-01");
});

test("time savings requires both assumptions and preserves negative estimates", () => {
  assert.equal(timeEstimate(375, "", "").state, "missing");
  assert.equal(timeEstimate(375, "3", "").state, "invalid");
  assert.equal(timeEstimate(375, "481", "1").state, "invalid");
  assert.deepEqual(timeEstimate(375, "3", "1"), { state: "valid", before: 3, after: 1, minutes: 750 });
  const negative = timeEstimate(2, "1,5", "2");
  assert.equal(negative.state === "valid" && negative.minutes, -1);
});
