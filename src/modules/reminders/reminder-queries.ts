import type { SupabaseClient } from "@supabase/supabase-js";

type ReminderRow = {
  id: string; title: string; notes: string | null; due_at: string; completed_at: string | null;
  order_id: string | null;
  order: { id: string; title: string; order_number: string } | null;
};

export function reminderListQuery(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  status: "open" | "completed",
  page: number,
) {
  let request = supabase.from("reminders")
    .select("id,title,notes,due_at,completed_at,order_id,order:orders!reminders_organization_order_fkey(id,title,order_number)")
    .eq("organization_id", organizationId).eq("user_id", userId);
  request = status === "open" ? request.is("completed_at", null) : request.not("completed_at", "is", null);
  const start = (page - 1) * 20;
  return request.order("due_at", { ascending: status === "open" })
    .order("id", { ascending: false }).range(start, start + 20)
    .overrideTypes<ReminderRow[], { merge: false }>();
}

export function dueRemindersQuery(supabase: SupabaseClient, organizationId: string, userId: string, now: string) {
  return supabase.from("reminders").select("id,title,due_at")
    .eq("organization_id", organizationId).eq("user_id", userId)
    .is("completed_at", null).lte("due_at", now)
    .order("due_at", { ascending: true }).order("id", { ascending: true }).limit(5);
}
