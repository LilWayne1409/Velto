"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { refreshNotificationCounts } from "@/components/layout/notification-counts";

export function OrderStatusForm({ orderId, status, update }: {
  orderId: string;
  status: string;
  update: (orderId: string, status: string) => Promise<{ error?: string }>;
}) {
  const [selected, setSelected] = useState(status);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return <form className="mt-4 flex flex-wrap gap-2" onSubmit={(event) => {
    event.preventDefault();
    if (selected === "cancelled" && status !== "cancelled" && !window.confirm("Diesen Auftrag wirklich stornieren?")) return;
    setError(""); setMessage("");
    startTransition(async () => {
      try {
        const result = await update(orderId, selected);
        if (result.error) { setError(result.error); return; }
        setMessage("Status gespeichert.");
        refreshNotificationCounts();
        router.refresh();
      } catch {
        setError("Der Status konnte nicht gespeichert werden.");
      }
    });
  }}>
    <label className="sr-only" htmlFor="order-status">Auftragsstatus</label>
    <select id="order-status" value={selected} onChange={(event) => setSelected(event.target.value)}
      className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm">
      <option value="new">Neu</option><option value="in_progress">In Bearbeitung</option>
      <option value="completed">Erledigt</option><option value="cancelled">Storniert</option>
    </select>
    <Button type="submit" disabled={pending || selected === status} className="min-h-11">Status speichern</Button>
    {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="w-full text-sm text-emerald-700">{message}</p>}
  </form>;
}
