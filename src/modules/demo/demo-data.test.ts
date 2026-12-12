import test from "node:test";
import assert from "node:assert/strict";
import { customers, demoMetrics, demoTrend, emails, orders, reports, sites, type DemoPeriod } from "./demo-data.ts";

test("demo records have consistent relationships", () => {
  for (const records of [customers, sites, orders]) {
    assert.equal(records.length, 10);
    assert.equal(new Set(records.map((record) => record.id)).size, records.length);
  }
  for (const site of sites) assert.ok(customers.some((customer) => customer.id === site.customerId));
  for (const order of orders) {
    assert.ok(customers.some((customer) => customer.id === order.customerId));
    assert.ok(sites.some((site) => site.id === order.siteId && site.customerId === order.customerId));
  }
  for (const report of reports) assert.ok(orders.some((order) => order.id === report.orderId && order.status === "Erledigt"));
});

test("period metrics derive from the same demo records and simulated analysis", () => {
  const initial = emails.filter((email) => email.initiallyAnalyzed).map((email) => email.id);
  const week = demoMetrics("7", initial);
  assert.equal(week.periodOrders.length, 4);
  assert.equal(week.analyzed, 0);
  assert.equal(demoMetrics("7", [...initial, "e1"]).savedMinutes, 10);
  const all = demoMetrics("all", initial);
  assert.equal(all.periodOrders.length, orders.length);
  assert.equal(all.completed.length, 4);
  assert.equal(all.reports, reports.length);
  assert.equal(all.savedMinutes, all.analyzed * 10);
  for (const period of ["7", "30", "180", "365", "all"] as DemoPeriod[]) {
    const metrics = demoMetrics(period, initial);
    const trend = demoTrend(period);
    assert.equal(trend.reduce((sum, bucket) => sum + bucket.created, 0), metrics.periodOrders.length);
    assert.equal(trend.reduce((sum, bucket) => sum + bucket.completed, 0), metrics.completed.length);
  }
});
