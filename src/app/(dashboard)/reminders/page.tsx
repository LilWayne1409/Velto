import Link from "next/link";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { getOrganizationTimezone } from "@/lib/region";
import { formatDateTime } from "@/lib/format";
import { localWorkTimeToUtc } from "@/modules/work-reports/work-time";
import { isReminderMigrationMissing, parseReminderPage, reminderSchema } from "@/modules/reminders/reminder-schema";
import { reminderListQuery } from "@/modules/reminders/reminder-queries";
import { ReminderCreateForm, type ReminderCreateState } from "@/components/reminders/reminder-create-form";
import { ReminderToggle } from "@/components/reminders/reminder-toggle";

async function createReminder(_state: ReminderCreateState, formData: FormData): Promise<ReminderCreateState> {
  "use server";
  const parsed = reminderSchema.safeParse({
    title: formData.get("title"), notes: formData.get("notes"),
    date: formData.get("date"), time: formData.get("time"), order_id: formData.get("order_id"),
  });
  if (!parsed.success) return { error: "Bitte prüfe Titel, Datum, Uhrzeit und Auftragszuordnung." };
  const { supabase, organizationId, user } = await requireOrganization();
  const timezone = await getOrganizationTimezone(supabase, organizationId);
  let dueAt: string | null;
  try {
    dueAt = localWorkTimeToUtc(`${parsed.data.date}T${parsed.data.time}`, timezone);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Der Zeitpunkt ist ungültig." };
  }
  if (!dueAt) return { error: "Bitte wähle Datum und Uhrzeit." };
  if (parsed.data.order_id) {
    const { data: order, error } = await supabase.from("orders").select("id")
      .eq("organization_id", organizationId).eq("id", parsed.data.order_id).maybeSingle();
    if (error) {
      console.error("Could not validate reminder order", { code: error.code });
      return { error: "Der Auftrag konnte nicht geprüft werden." };
    }
    if (!order) return { error: "Der Auftrag ist nicht mehr verfügbar." };
  }
  const { error } = await supabase.from("reminders").insert({
    organization_id: organizationId, user_id: user.id, title: parsed.data.title,
    notes: parsed.data.notes || null, due_at: dueAt, order_id: parsed.data.order_id || null,
  });
  if (error) {
    console.error("Could not create reminder", { code: error.code });
    return { error: isReminderMigrationMissing(error)
      ? "Für Erinnerungen fehlt Migration 033_personal_reminders.sql."
      : "Die Erinnerung konnte nicht gespeichert werden." };
  }
  revalidatePath("/reminders");
  revalidatePath("/dashboard");
  return { success: "Erinnerung gespeichert." };
}

async function toggleReminder(id: string, complete: boolean): Promise<{ error?: string }> {
  "use server";
  if (!z.string().uuid().safeParse(id).success || typeof complete !== "boolean") return { error: "Ungültige Erinnerung." };
  const { supabase, organizationId, user } = await requireOrganization();
  let request = supabase.from("reminders").update({ completed_at: complete ? new Date().toISOString() : null })
    .eq("organization_id", organizationId).eq("user_id", user.id).eq("id", id);
  request = complete ? request.is("completed_at", null) : request.not("completed_at", "is", null);
  const { data, error } = await request.select("id").maybeSingle();
  if (error || !data) {
    console.error("Could not update reminder", { code: error?.code });
    return { error: "Die Erinnerung konnte nicht aktualisiert werden oder wurde bereits geändert." };
  }
  revalidatePath("/reminders");
  revalidatePath("/dashboard");
  return {};
}

function pageHref(status: string, page: number) {
  const params = new URLSearchParams({ status });
  if (page > 1) params.set("page", String(page));
  return `/reminders?${params}`;
}

export default async function RemindersPage({ searchParams }: {
  searchParams: Promise<{ orderId?: string | string[]; status?: string | string[]; page?: string | string[] }>;
}) {
  const { supabase, organizationId, user } = await requireOrganization();
  const params = await searchParams;
  const page = parseReminderPage(params.page);
  if (!page || (params.status !== undefined && params.status !== "open" && params.status !== "completed")) notFound();
  const status = params.status === "completed" ? "completed" : "open";
  const timezone = await getOrganizationTimezone(supabase, organizationId);
  const orderId = typeof params.orderId === "string" && z.string().uuid().safeParse(params.orderId).success ? params.orderId : null;
  const invalidOrder = params.orderId !== undefined && !orderId;
  const [reminders, selectedOrder] = await Promise.all([
    reminderListQuery(supabase, organizationId, user.id, status, page),
    orderId ? supabase.from("orders").select("id,title,order_number").eq("organization_id", organizationId).eq("id", orderId).maybeSingle() : Promise.resolve(null),
  ]);
  if (isReminderMigrationMissing(reminders.error)) return <div className="p-5 md:p-8">
    <h1 className="text-2xl font-semibold">Erinnerungen</h1>
    <p role="alert" className="mt-6 rounded-xl bg-amber-50 p-5 text-sm text-amber-800">Für Erinnerungen muss Migration 033_personal_reminders.sql manuell angewendet werden.</p>
  </div>;
  if (reminders.error || selectedOrder?.error) {
    console.error("Could not load reminders", { code: reminders.error?.code ?? selectedOrder?.error?.code });
    throw new Error("Die Erinnerungen konnten nicht geladen werden.");
  }
  const selected = selectedOrder?.data ?? null;
  const rows = reminders.data ?? [];
  const now = new Date().getTime();
  return <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8">
    <p className="text-sm text-slate-500">Persönliche Organisation</p>
    <h1 className="mt-1 text-2xl font-semibold">Erinnerungen</h1>
    <p className="mt-2 text-sm text-slate-600">Diese Einträge sind nur für dich im aktuellen Unternehmen sichtbar. Fällige Einträge erscheinen im Dashboard.</p>
    <p className="mt-1 text-sm text-slate-500">Es werden keine Push- oder E-Mail-Benachrichtigungen versendet.</p>
    {(invalidOrder || (orderId && !selected)) && <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Der ausgewählte Auftrag ist nicht verfügbar. <Link className="underline" href="/reminders">Ohne Auftragsbezug fortfahren</Link></p>}
    <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold">Neue Erinnerung</h2>
      {!invalidOrder && (!orderId || selected) && <ReminderCreateForm order={selected} timezone={timezone} create={createReminder} />}
    </section>
    <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{status === "open" ? "Offene Erinnerungen" : "Erledigte Erinnerungen"}</h2>
        <nav className="flex gap-4 text-sm" aria-label="Erinnerungen filtern">
          <Link className="underline" aria-current={status === "open" ? "page" : undefined} href={pageHref("open", 1)}>Offen</Link>
          <Link className="underline" aria-current={status === "completed" ? "page" : undefined} href={pageHref("completed", 1)}>Erledigt</Link>
        </nav>
      </div>
      {!rows.length ? <p className="mt-5 text-sm text-slate-500">{page > 1 ? "Auf dieser Seite gibt es keine Einträge." : "Hier gibt es noch keine Erinnerungen."}</p>
        : <ul className="mt-4 divide-y divide-slate-100">{rows.slice(0, 20).map((reminder) => {
          const order = reminder.order;
          const overdue = !reminder.completed_at && new Date(reminder.due_at).getTime() <= now;
          return <li key={reminder.id} className="flex flex-wrap items-start justify-between gap-4 py-4">
            <div className="min-w-0">
              <p className="break-words font-medium">{reminder.title}</p>
              <p className={`mt-1 text-sm ${overdue ? "text-amber-800" : "text-slate-500"}`}>{overdue ? "Fällig seit " : "Termin: "}{formatDateTime(reminder.due_at, timezone)}</p>
              {reminder.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600">{reminder.notes}</p>}
              {order && <Link href={`/orders/${order.id}`} className="mt-2 inline-block text-sm text-slate-700 underline">{order.order_number} · {order.title}</Link>}
              {reminder.order_id && !order && <p className="mt-2 text-xs text-slate-500">Der zugehörige Auftrag ist nicht mehr sichtbar.</p>}
            </div>
            <ReminderToggle id={reminder.id} completed={Boolean(reminder.completed_at)} toggle={toggleReminder} />
          </li>;
        })}</ul>}
      <nav className="mt-4 flex gap-4 text-sm" aria-label="Erinnerungsseiten">
        {page > 1 && <Link href={pageHref(status, page - 1)} className="underline">Zurück</Link>}
        <span className="text-slate-500">Seite {page}</span>
        {rows.length > 20 && <Link href={pageHref(status, page + 1)} className="underline">Weiter</Link>}
      </nav>
    </section>
  </div>;
}
