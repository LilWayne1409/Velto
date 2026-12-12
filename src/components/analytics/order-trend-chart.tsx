"use client";

import { useState } from "react";

type Bucket = { start: string; end: string; created: number; completed: number };

export function OrderTrendChart({ buckets, timezone }: { buckets: Bucket[]; timezone: string }) {
  const [active, setActive] = useState<number | null>(null);
  if (!buckets.length || buckets.every((bucket) => bucket.created === 0 && bucket.completed === 0)) {
    return <p className="mt-8 rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">Für diesen Zeitraum liegen keine Aufträge vor.</p>;
  }
  const max = Math.max(4, Math.ceil(Math.max(...buckets.flatMap((bucket) => [bucket.created, bucket.completed])) / 4) * 4);
  const format = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: timezone });
  const formatFull = new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short", timeZone: timezone });
  const selected = active === null ? null : buckets[active];
  const labelStep = Math.ceil(buckets.length / 6);

  return <div className="mt-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-600 dark:text-slate-300">
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-blue-500 dark:bg-blue-400" />Neue Aufträge</span>
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />Abgeschlossene Aufträge</span>
      </div>
      <span className="text-xs text-slate-500 dark:text-slate-400">Balken auswählen für Details</span>
    </div>
    <div aria-live="polite" className="mt-4 min-h-16 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
      {selected ? <><span className="font-medium text-slate-800 dark:text-slate-100">{formatFull.format(new Date(selected.start))} – {formatFull.format(new Date(selected.end))}</span>
        <span className="mt-1 block">Neu: {selected.created.toLocaleString("de-DE")} · Abgeschlossen: {selected.completed.toLocaleString("de-DE")} · Ende ausgeschlossen</span></> :
        <span>Zeitraum und Werte erscheinen beim Auswählen eines Balkens.</span>}
    </div>
    <div className="mt-5 overflow-x-auto">
      <div className={buckets.length > 12 ? "min-w-[44rem]" : "min-w-[24rem]"}>
        <div className="flex">
          <div className="flex h-52 w-10 shrink-0 flex-col justify-between pb-0 text-right text-xs text-slate-500 dark:text-slate-400">
            {[4, 3, 2, 1, 0].map((step) => <span key={step}>{(max * step / 4).toLocaleString("de-DE")}</span>)}
          </div>
          <div className="relative ml-3 h-52 flex-1">
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((line) => <div key={line} className="border-t border-slate-200 dark:border-slate-600" />)}
            </div>
            <div className="relative flex h-full items-end">
              {buckets.map((bucket, index) => <button key={bucket.start} type="button"
                aria-label={`${formatFull.format(new Date(bucket.start))} bis ${formatFull.format(new Date(bucket.end))}, Ende ausgeschlossen: ${bucket.created} neue und ${bucket.completed} abgeschlossene Aufträge`}
                onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onClick={() => setActive(index)}
                className="group flex h-full min-w-0 flex-1 items-end justify-center gap-px rounded-sm px-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400">
                <span className="w-full max-w-5 rounded-t bg-blue-500 group-hover:bg-blue-600 dark:bg-blue-400 dark:group-hover:bg-blue-300" style={{ height: `${bucket.created / max * 100}%` }} />
                <span className="w-full max-w-5 rounded-t bg-emerald-500 group-hover:bg-emerald-600 dark:group-hover:bg-emerald-400" style={{ height: `${bucket.completed / max * 100}%` }} />
              </button>)}
            </div>
          </div>
        </div>
        <div className="ml-[3.25rem] mt-2 flex text-[10px] text-slate-500 dark:text-slate-400">
          {buckets.map((bucket, index) => <span key={bucket.start} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
            {(index % labelStep === 0 || index === buckets.length - 1) && format.format(new Date(bucket.start))}
          </span>)}
        </div>
      </div>
    </div>
    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Die Achse zeigt den Beginn jedes Abschnitts in {timezone}. Auf kleinen Displays lässt sich das Diagramm seitlich verschieben.</p>
  </div>;
}
