import test from "node:test";
import assert from "node:assert/strict";
import { localWorkTimeToUtc, parseReportTimeInputs, parseWorkTimes, workTimeInputValue } from "./work-time.ts";

test("work times use the organization timezone and retain incomplete entries", () => {
  assert.deepEqual(parseWorkTimes("2026-07-01T10:30", "", "Europe/Berlin"), {
    startedAt: "2026-07-01T08:30:00.000Z",
    endedAt: null,
  });
  assert.equal(localWorkTimeToUtc("2026-01-01T10:30", "America/New_York"), "2026-01-01T15:30:00.000Z");
  assert.equal(workTimeInputValue("2026-07-01T08:30:00Z", "Europe/Berlin"), "2026-07-01T10:30");
});

test("invalid, ambiguous, nonexistent and reversed work times are rejected", () => {
  assert.throws(() => localWorkTimeToUtc("2026-02-30T10:00", "UTC"));
  assert.throws(() => localWorkTimeToUtc("2026-03-29T02:30", "Europe/Berlin"), /Zeitumstellung/);
  assert.throws(() => localWorkTimeToUtc("2026-10-25T02:30", "Europe/Berlin"), /Zeitumstellung/);
  assert.throws(() => parseWorkTimes("2026-07-01T10:00", "2026-07-01T09:00", "UTC"), /Arbeitsende/);
});

test("separate date and time inputs determine the report day without inventing timestamps", () => {
  const empty = { startDate: "", startTime: "", endDate: "", endTime: "", reportDate: "2026-07-02" };
  assert.deepEqual(parseReportTimeInputs(empty, "Europe/Berlin"), { startedAt: null, endedAt: null, reportDate: "2026-07-02" });
  assert.deepEqual(parseReportTimeInputs({ ...empty, startDate: "2026-07-01", startTime: "23:00", endDate: "2026-07-02", endTime: "01:00" }, "Europe/Berlin"), {
    startedAt: "2026-07-01T21:00:00.000Z", endedAt: "2026-07-01T23:00:00.000Z", reportDate: "2026-07-01",
  });
  assert.deepEqual(parseReportTimeInputs({ ...empty, endDate: "2026-07-03", endTime: "01:00" }, "America/New_York"), {
    startedAt: null, endedAt: "2026-07-03T05:00:00.000Z", reportDate: "2026-07-03",
  });
});

test("split time inputs reject incomplete, invalid, reversed and DST-ambiguous values", () => {
  const empty = { startDate: "", startTime: "", endDate: "", endTime: "", reportDate: "2026-07-02" };
  assert.throws(() => parseReportTimeInputs({ ...empty, startDate: "2026-07-01" }, "UTC"), /Datum und Uhrzeit/);
  assert.throws(() => parseReportTimeInputs({ ...empty, endTime: "12:00" }, "UTC"), /Datum und Uhrzeit/);
  assert.throws(() => parseReportTimeInputs({ ...empty, startDate: "2026-02-30", startTime: "12:00" }, "UTC"));
  assert.throws(() => parseReportTimeInputs({ ...empty, startDate: "2026-10-25", startTime: "02:30" }, "Europe/Berlin"), /Zeitumstellung/);
  assert.throws(() => parseReportTimeInputs({ ...empty, startDate: "2026-07-02", startTime: "12:00", endDate: "2026-07-01", endTime: "12:00" }, "UTC"), /Arbeitsende/);
});
