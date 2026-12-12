"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";

export type ReminderCreateState = { error?: string; success?: string };

export function ReminderCreateForm({ order, timezone, create }: {
  order: { id: string; title: string; order_number: string } | null;
  timezone: string;
  create: (state: ReminderCreateState, data: FormData) => Promise<ReminderCreateState>;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");
  const [state, action, pending] = useActionState(async (previous: ReminderCreateState, data: FormData) => {
    try {
      const result = await create(previous, data);
      if (result.success) { setTitle(""); setDate(""); setTime(""); setNotes(""); }
      return result;
    } catch (error) {
      console.error("Reminder creation request failed", { type: error instanceof Error ? error.name : "unknown" });
      return { error: "Die Speicheranfrage ist fehlgeschlagen. Bitte prüfe deine Verbindung." };
    }
  }, {});
  const input = "mt-2 min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
  return <form action={action} className="mt-5 grid gap-4 sm:grid-cols-2">
    <label className="text-sm font-medium sm:col-span-2">Woran möchtest du erinnert werden? *
      <input name="title" required minLength={2} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} className={input} placeholder="z. B. Reparatur nachkontrollieren" />
    </label>
    <label className="text-sm font-medium">Datum *
      <input name="date" type="date" lang="de-DE" required value={date} onChange={(event) => setDate(event.target.value)} className={input} />
    </label>
    <label className="text-sm font-medium">Uhrzeit * <span className="font-normal text-slate-500">({timezone})</span>
      <input name="time" type="time" lang="de-DE" step="60" required value={time} onChange={(event) => setTime(event.target.value)} className={input} />
    </label>
    <label className="text-sm font-medium sm:col-span-2">Notiz
      <textarea name="notes" rows={3} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} className={input} />
    </label>
    <input name="order_id" type="hidden" value={order?.id ?? ""} />
    {order && <p className="text-sm text-slate-600 sm:col-span-2">Auftrag: {order.order_number} · {order.title}</p>}
    {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2">{state.error}</p>}
    {state.success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 sm:col-span-2">{state.success}</p>}
    <div className="sm:col-span-2"><Button type="submit" disabled={pending} className="min-h-11">{pending ? "Speichern …" : "Erinnerung speichern"}</Button></div>
  </form>;
}
