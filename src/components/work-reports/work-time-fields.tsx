"use client";

import { useState } from "react";

function germanDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split("-").reverse().join(".") : "";
}

export function WorkTimeFields({ timezone, today }: { timezone: string; today: string }) {
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("");
  const [reportDate, setReportDate] = useState(today);
  const hasWorkTime = Boolean(startDate || startTime || endDate || endTime);
  const reversed = Boolean(startDate && startTime && endDate && endTime && `${startDate}T${startTime}` > `${endDate}T${endTime}`);
  const inputStyle = "mt-2 h-12 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3";

  return <div className="space-y-4 sm:col-span-2">
    <div>
      <h3 className="text-sm font-semibold">Wann wurde gearbeitet?</h3>
      <p className="mt-1 text-sm text-slate-600">Beginn und Ende sind optional. Für jede Angabe bitte Datum und Uhrzeit auswählen ({timezone}, 24 Stunden).</p>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <fieldset className="min-w-0 rounded-xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-medium">Arbeitsbeginn</legend>
        <label className="block text-sm">Datum
          <input type="date" name="work_start_date" lang="de-DE" value={startDate} onChange={(event) => setStartDate(event.target.value)} required={Boolean(startTime)} className={inputStyle} />
          <span className="mt-1 block text-xs text-slate-500">{startDate ? germanDate(startDate) : "TT.MM.JJJJ"}</span>
        </label>
        <label className="mt-3 block text-sm">Uhrzeit
          <input type="time" name="work_start_time" lang="de-DE" step="60" value={startTime} onChange={(event) => setStartTime(event.target.value)} required={Boolean(startDate)} className={inputStyle} />
        </label>
      </fieldset>
      <fieldset className="min-w-0 rounded-xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-medium">Arbeitsende</legend>
        <label className="block text-sm">Datum
          <input type="date" name="work_end_date" lang="de-DE" value={endDate} onChange={(event) => setEndDate(event.target.value)} required={Boolean(endTime)} min={startDate || undefined} className={inputStyle} />
          <span className="mt-1 block text-xs text-slate-500">{endDate ? germanDate(endDate) : "TT.MM.JJJJ"}</span>
        </label>
        <label className="mt-3 block text-sm">Uhrzeit
          <input type="time" name="work_end_time" lang="de-DE" step="60" value={endTime} onChange={(event) => setEndTime(event.target.value)} required={Boolean(endDate)} min={startDate === endDate && startTime ? startTime : undefined} className={inputStyle} />
        </label>
      </fieldset>
    </div>
    {reversed && <p role="alert" className="text-sm text-red-700">Das Arbeitsende darf nicht vor dem Arbeitsbeginn liegen.</p>}
    {!hasWorkTime && <label className="block max-w-sm text-sm font-medium">Datum der Arbeit *
      <span className="mt-1 block text-xs font-normal text-slate-500">Wenn keine Uhrzeiten bekannt sind, wähle den Arbeitstag aus.</span>
      <input type="date" name="report_date" lang="de-DE" value={reportDate} onChange={(event) => setReportDate(event.target.value)} required className={inputStyle} />
      <span className="mt-1 block text-xs font-normal text-slate-500">{reportDate ? germanDate(reportDate) : "TT.MM.JJJJ"}</span>
    </label>}
  </div>;
}
