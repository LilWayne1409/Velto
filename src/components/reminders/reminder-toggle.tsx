"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function ReminderToggle({ id, completed, toggle }: {
  id: string;
  completed: boolean;
  toggle: (id: string, complete: boolean) => Promise<{ error?: string }>;
}) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return <div>
    <Button type="button" variant="secondary" disabled={pending} className="min-h-11" onClick={() => {
      setError("");
      startTransition(async () => {
        try {
          const result = await toggle(id, !completed);
          if (result.error) { setError(result.error); return; }
          router.refresh();
        } catch (error) {
          console.error("Reminder update request failed", { type: error instanceof Error ? error.name : "unknown" });
          setError("Die Erinnerung konnte nicht aktualisiert werden.");
        }
      });
    }}>{pending ? "Speichern …" : completed ? "Wieder öffnen" : "Erledigt"}</Button>
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
  </div>;
}
