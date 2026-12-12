"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { ReportSuggestion } from "@/modules/ai/work-report-assistant";
import { canReplaceSuggestion, planReportSuggestions } from "@/modules/work-reports/suggestion-apply";

const fields: Array<{ key: keyof ReportSuggestion; label: string; max: number }> = [
  { key: "findings", label: "Feststellungen und Schäden", max: 5000 },
  { key: "work_performed", label: "Ausgeführte Arbeiten", max: 5000 },
  { key: "used_material", label: "Verwendetes Material", max: 2000 },
  { key: "result", label: "Ergebnis", max: 2000 },
  { key: "open_items", label: "Weitere Maßnahmen und offene Punkte", max: 2000 },
];
type Conflict = { key: string; current: string; proposed: string };

export function ReportAiAssistant({ configured, consent, migrationMissing, lookupFailed }: {
  configured: boolean;
  consent: boolean;
  migrationMissing: boolean;
  lookupFailed: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function getFields() {
    const form = root.current?.closest("form");
    const elements: Array<(typeof fields)[number] & { element: HTMLTextAreaElement }> = [];
    for (const field of fields) {
      const element = form?.elements.namedItem(field.key);
      if (!(element instanceof HTMLTextAreaElement)) return null;
      elements.push({ ...field, element });
    }
    return elements;
  }

  async function generate() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/ai/suggest-work-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes, confirmed }),
      });
      const data = await response.json() as { suggestion?: ReportSuggestion; error?: string };
      if (!response.ok || !data.suggestion) {
        setError(data.error ?? "Der Vorschlag konnte nicht erstellt werden.");
        return;
      }
      const elements = getFields();
      if (!elements) {
        setError("Die Berichtsfelder konnten nicht gefunden werden. Es wurde nichts übernommen.");
        return;
      }
      const suggestion = data.suggestion;
      const plan = planReportSuggestions(elements.map((field) => ({
        key: field.key, current: field.element.value, proposed: suggestion[field.key],
      })));
      for (const change of plan.ready) {
        const field = elements.find((item) => item.key === change.key);
        if (field) {
          field.element.value = change.proposed;
          field.element.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
      setConflicts(plan.conflicts);
      if (plan.ready.length || plan.conflicts.length) {
        setNotice("Der Bericht wurde mit KI vorbereitet. Bitte prüfe und bearbeite alle Angaben. Vorhandene Texte bleiben erhalten.");
      } else {
        setNotice("Die KI hat keine neuen Angaben zum Übernehmen gefunden.");
      }
    } catch {
      setError("Der Vorschlag konnte nicht geladen werden. Bitte prüfe die Verbindung und versuche es erneut.");
    } finally {
      setBusy(false);
    }
  }

  function replace(conflict: Conflict) {
    const field = getFields()?.find((item) => item.key === conflict.key);
    if (!field) {
      setError("Das Berichtsfeld konnte nicht gefunden werden. Dein Text wurde nicht geändert.");
      return;
    }
    if (!canReplaceSuggestion(field.element.value, conflict.current, conflict.proposed, field.max)) {
      setConflicts((current) => current.map((item) => item.key === conflict.key ? { ...item, current: field.element.value } : item));
      setError("Der vorhandene Text hat sich geändert. Bitte prüfe ihn erneut, bevor du ihn ersetzt.");
      return;
    }
    field.element.value = conflict.proposed;
    field.element.dispatchEvent(new Event("input", { bubbles: true }));
    setConflicts((current) => current.filter((item) => item.key !== conflict.key));
    setError(null);
    setNotice("Der gewählte Text wurde durch den KI-Vorschlag ersetzt. Bitte prüfe ihn vor dem Einreichen.");
  }

  return <div ref={root} className="sm:col-span-2">
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <label htmlFor="report-ai-notes" className="block text-base font-semibold">Was ist vor Ort passiert?</label>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Schreiben Sie einfach auf, was Sie festgestellt und gemacht haben. Es müssen keine vollständigen Sätze sein. Die KI hilft Ihnen dabei, daraus einen ordentlichen Arbeitsbericht zu machen.
      </p>
      {migrationMissing ? <p className="mt-3 text-sm text-amber-800">Die Funktion benötigt Migration 030. <Link className="underline" href="/settings#report-ai">Zu den Einstellungen</Link></p> :
        lookupFailed ? <p role="alert" className="mt-3 text-sm text-red-700">Die Organisationsfreigabe konnte nicht geprüft werden.</p> :
        !consent ? <p className="mt-3 text-sm text-amber-800">Die separate Organisationsfreigabe fehlt. <Link className="underline" href="/settings#report-ai">Zu den Einstellungen</Link></p> :
          !configured ? <p className="mt-3 text-sm text-amber-800">OpenRouter ist serverseitig nicht vollständig konfiguriert.</p> : <>
            <textarea id="report-ai-notes" value={notes} onChange={(event) => { setNotes(event.target.value); setNotice(null); setConflicts([]); }} disabled={busy}
              maxLength={5000} rows={5} placeholder="Lampe am Eingang funktioniert nicht. Leuchtmittel geprüft, scheint in Ordnung zu sein. Bewegungsmelder reagiert nicht. Elektriker soll das überprüfen."
              className="mt-3 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2" />
            <p className="mt-2 text-xs leading-5 text-slate-600">
              Nur diese Notizen werden nach Ihrer Bestätigung an OpenRouter übermittelt, keine Fotos, Sprachnachrichten oder Akten.
              Die Notizen werden nicht selbst gespeichert. Wichtige Rohnotizen bitte in ein Berichtsfeld übernehmen.
            </p>
            <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} disabled={busy} className="mt-1" />
              <span>Ich bestätige die Übermittlung dieser Notizen an OpenRouter.</span>
            </label>
            <button type="button" onClick={generate} disabled={busy || !confirmed || notes.trim().length < 3}
              className="mt-4 min-h-12 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? "Bericht wird vorbereitet …" : "Bericht mit KI vorbereiten"}
            </button>
          </>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-3 text-sm font-medium text-emerald-700">{notice}</p>}
      {conflicts.length > 0 && <div className="mt-4 space-y-3">
        <p className="text-sm font-semibold">Diese Felder enthalten bereits eigenen Text. Wählen Sie, was erhalten bleiben soll.</p>
        {conflicts.map((conflict) => {
          const label = fields.find((field) => field.key === conflict.key)?.label ?? conflict.key;
          return <div key={conflict.key} className="rounded-lg border border-slate-200 bg-white p-3">
            <p className="text-sm font-semibold">{label}</p>
            <p className="mt-2 text-xs font-medium text-slate-500">Bisheriger Text</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{conflict.current}</p>
            <p className="mt-2 text-xs font-medium text-slate-500">KI-Vorschlag</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{conflict.proposed}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => setConflicts((current) => current.filter((item) => item.key !== conflict.key))} className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm disabled:opacity-50">Eigenen Text behalten</button>
              <button type="button" disabled={busy} onClick={() => replace(conflict)} className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm disabled:opacity-50">Durch KI-Vorschlag ersetzen</button>
            </div>
          </div>;
        })}
      </div>}
    </div>
  </div>;
}
