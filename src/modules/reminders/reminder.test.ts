import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { localWorkTimeToUtc } from "../work-reports/work-time.ts";
import { isReminderMigrationMissing, parseReminderPage, reminderSchema } from "./reminder-schema.ts";
import { dueRemindersQuery, reminderListQuery } from "./reminder-queries.ts";

const org = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const user = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const valid = { title: "Reparatur prüfen", notes: "", date: "2026-12-10", time: "09:30", order_id: "" };

test("validates reminders and interprets appointments in the organization timezone", () => {
  assert.equal(reminderSchema.safeParse(valid).success, true);
  for (const patch of [
    { title: " " }, { date: "2026-02-29" }, { time: "25:00" }, { order_id: "other" },
    { notes: "a".repeat(2001) },
  ]) assert.equal(reminderSchema.safeParse({ ...valid, ...patch }).success, false);
  assert.equal(localWorkTimeToUtc(`${valid.date}T${valid.time}`, "Europe/Berlin"), "2026-12-10T08:30:00.000Z");
  assert.throws(() => localWorkTimeToUtc("2026-03-29T02:30", "Europe/Berlin"), /Zeitumstellung/);
  assert.equal(parseReminderPage("0"), null);
  assert.equal(parseReminderPage("2"), 2);
  assert.equal(isReminderMigrationMissing({ code: "PGRST205" }), true);
  assert.equal(isReminderMigrationMissing({ code: "42501" }), false);
});

test("reminder and due queries always constrain tenant and owner and paginate", async () => {
  const requests: URL[] = [];
  const client = createClient("https://test.invalid", "synthetic-test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input) => {
      requests.push(new URL(input instanceof Request ? input.url : input.toString()));
      return Response.json([]);
    } },
  });
  await Promise.all([
    reminderListQuery(client, org, user, "open", 2),
    reminderListQuery(client, org, user, "completed", 1),
    dueRemindersQuery(client, org, user, "2026-12-10T12:00:00.000Z"),
  ]);
  assert.ok(requests.every((url) => url.searchParams.get("organization_id") === `eq.${org}`));
  assert.ok(requests.every((url) => url.searchParams.get("user_id") === `eq.${user}`));
  const open = requests.find((url) => url.searchParams.get("offset") === "20");
  assert.equal(open?.searchParams.get("limit"), "21");
  assert.equal(open?.searchParams.get("completed_at"), "is.null");
  assert.equal(open?.searchParams.get("order"), "due_at.asc,id.desc");
  const completed = requests.find((url) => url.searchParams.get("completed_at") === "not.is.null");
  assert.equal(completed?.searchParams.get("order"), "due_at.desc,id.desc");
  const due = requests.find((url) => url.searchParams.has("due_at"));
  assert.equal(due?.searchParams.get("due_at"), "lte.2026-12-10T12:00:00.000Z");
  assert.equal(due?.searchParams.get("limit"), "5");
});
