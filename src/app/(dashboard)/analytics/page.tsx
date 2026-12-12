import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { getOrganizationTimezone } from "@/lib/region";
import { loadAnalytics } from "@/modules/analytics/metrics";
import { periods, periodLabels, timeEstimate } from "@/modules/analytics/period";
import { OrderTrendChart } from "@/components/analytics/order-trend-chart";
import { BarChart3, CalendarDays, Clock3, Sparkles } from "lucide-react";

function number(value: number, decimals = 0) {
  return value.toLocaleString("de-DE", { maximumFractionDigits: decimals });
}

function comparison(current: number, previous: number | null) {
  if (previous === null) return "Kein Vergleich für den Gesamtzeitraum";
  const difference = current - previous;
  return `Vorzeitraum: ${number(previous)} · ${difference > 0 ? "+" : ""}${number(difference)}`;
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string | string[]; manual?: string | string[]; remaining?: string | string[] }>;
}) {
  const { supabase, organizationId, role } = await requireOrganization();
  if (role !== "owner" && role !== "admin") {
    return <div className="p-5 md:p-8"><h1 className="text-2xl font-semibold">Analytics</h1>
      <p role="alert" className="mt-4 text-sm text-slate-600 dark:text-slate-300">Die Unternehmensauswertung ist Ownern und Admins vorbehalten.</p></div>;
  }
  const query = await searchParams;
  const parsedPeriod = z.enum(periods).safeParse(query.period ?? "30d");
  if (!parsedPeriod.success) {
    return <div className="p-5 md:p-8"><h1 className="text-2xl font-semibold">Analytics</h1>
      <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">Ungültiger Zeitraum. Bitte öffne Analytics erneut über die Navigation.</p></div>;
  }
  const period = parsedPeriod.data;
  const manual = typeof query.manual === "string" ? query.manual : "";
  const remaining = typeof query.remaining === "string" ? query.remaining : "";
  const timezone = await getOrganizationTimezone(supabase, organizationId);
  const analytics = await loadAnalytics(supabase, organizationId, timezone, period, new Date());
  const estimate = timeEstimate(analytics.analyzedEmails, manual, remaining);
  const cards = [
    { title: "Neue Aufträge", value: analytics.created, detail: comparison(analytics.created, analytics.previous.created), accent: "bg-blue-500" },
    { title: "Abgeschlossene Aufträge", value: analytics.completed, detail: comparison(analytics.completed, analytics.previous.completed), accent: "bg-emerald-500" },
    { title: "Offene Aufträge", value: analytics.open, detail: "Aktueller Bestand, unabhängig vom Zeitraum", accent: "bg-teal-500" },
    { title: "Überfällige Aufträge", value: analytics.overdue, detail: "Aktueller Bestand, unabhängig vom Zeitraum", accent: "bg-red-500" },
    { title: "Eingegangene E-Mails", value: analytics.received, detail: comparison(analytics.received, analytics.previous.received) },
    { title: "Als Auftrag klassifizierte E-Mails", value: analytics.orderRequests, detail: "Aktuelle Klassifikation nach Empfangsdatum" },
    { title: "Analysierte E-Mails", value: analytics.analyzedEmails, detail: comparison(analytics.analyzedEmails, analytics.previous.analyzed) },
    { title: "KI-Läufe mit Antwortvorschlag", value: analytics.replySuggestions, detail: comparison(analytics.replySuggestions, analytics.previous.replies) },
    { title: "Eingereichte Arbeitsberichte", value: analytics.submittedReports, detail: comparison(analytics.submittedReports, analytics.previous.reports) },
    { title: "Auftragsaktivitäten", value: analytics.activityCount, detail: comparison(analytics.activityCount, analytics.previous.activities) },
  ];

  const statuses = [
    { label: "Offen", detail: "Neu, nicht überfällig", value: analytics.orderStatus.new, color: "#3b82f6" },
    { label: "In Bearbeitung", detail: "Nicht überfällig", value: analytics.orderStatus.inProgress, color: "#f59e0b" },
    { label: "Abgeschlossen", detail: "Aktueller Status", value: analytics.orderStatus.completed, color: "#10b981" },
    { label: "Überfällig", detail: "Offen oder in Bearbeitung", value: analytics.orderStatus.overdue, color: "#ef4444" },
  ];
  const statusTotal = statuses.reduce((sum, item) => sum + item.value, 0);
  let offset = 0;
  const statusGradient = statuses.map((item) => {
    const start = offset;
    offset += statusTotal ? item.value / statusTotal * 100 : 0;
    return `${item.color} ${start}% ${offset}%`;
  }).join(", ");
  const activitySeries = [
    { label: "Auftragsanfragen", detail: "E-Mails mit aktueller Klassifikation als Auftragsanfrage", value: analytics.orderRequests, color: "bg-blue-500" },
    { label: "Analysierte E-Mails", detail: "Unterschiedliche E-Mails mit erfolgreicher Analyse", value: analytics.analyzedEmails, color: "bg-emerald-500" },
    { label: "Antwortvorschläge", detail: "Erfolgreiche KI-Läufe mit Vorschlag; mehrere Läufe je E-Mail möglich", value: analytics.replySuggestions, color: "bg-violet-500" },
    { label: "Arbeitsberichte", detail: "Aktuell eingereicht oder freigegeben, nach Erstellungsdatum", value: analytics.submittedReports, color: "bg-amber-500" },
  ];
  const maxActivity = Math.max(1, ...activitySeries.map((item) => item.value));

  return <div className="mx-auto max-w-[1600px] p-5 text-slate-900 dark:text-slate-100 md:p-8">
    <div className="flex flex-wrap items-end justify-between gap-5 border-b border-teal-100 pb-6 dark:border-teal-900">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-teal-700 dark:text-teal-300"><BarChart3 size={16} /> Unternehmensübersicht</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Analytics</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Deine Geschäftstätigkeit und der Nutzen von Velto auf einen Blick.</p>
      </div>
      <form method="get" className="flex flex-wrap items-end gap-3">
      <label className="text-sm font-medium">Zeitraum
        <select name="period" defaultValue={period} className="mt-2 block h-11 min-w-48 rounded-xl border border-slate-300 bg-white px-3 text-slate-900 focus:border-teal-500 focus:outline-teal-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">
          {periods.map((value) => <option key={value} value={value}>{periodLabels[value]}</option>)}
        </select>
      </label>
      {manual && <input type="hidden" name="manual" value={manual} />}
      {remaining && <input type="hidden" name="remaining" value={remaining} />}
      <button type="submit" className="min-h-11 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:bg-teal-600 dark:hover:bg-teal-500">Anwenden</button>
      </form>
    </div>
    <p className="mt-5 flex items-start gap-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
      <CalendarDays size={15} className="mt-0.5 shrink-0" /><span>
      {analytics.range.start ? `${formatDateTime(analytics.range.start, timezone)} bis ` : "Seit Beginn bis "}
      {formatDateTime(analytics.range.end, timezone)} ({timezone}); Zeitraumende ausgeschlossen.
      {analytics.range.start && " Der Vorzeitraum ist gleich lang und endet am Beginn des ausgewählten Zeitraums."}
      </span>
    </p>

    <section aria-label="Auftragskennzahlen" className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.slice(0, 4).map((card) => <article key={card.title} className="relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className={`absolute inset-x-0 top-0 h-1 ${card.accent}`} />
        <h2 className="text-sm font-medium text-slate-600 dark:text-slate-300">{card.title}</h2>
        <p className="mt-3 text-3xl font-semibold tracking-tight">{number(card.value)}</p>
        <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{card.detail}</p>
      </article>)}
    </section>

    <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
        <h2 className="text-lg font-semibold">Auftragsentwicklung</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Neue Aufträge nach Anlage und aktuell abgeschlossene Aufträge nach letztem Abschluss.</p>
        <OrderTrendChart buckets={analytics.timeline} timezone={timezone} />
        <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {period === "7d" || period === "30d" ? "Abschnitte von jeweils 24 Stunden ab Zeitraumstart." : "Gleich lange Abschnitte über den gewählten Zeitraum; bei langen Gesamtzeiträumen zusammengefasst."}
        </p>
      </section>

      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
        <h2 className="text-lg font-semibold">Auftragsstatus</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Heutiger Status der im Zeitraum angelegten Aufträge.</p>
        {statusTotal === 0 ? <p className="mt-8 rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400">Keine aktiven oder abgeschlossenen Aufträge vorhanden.</p> :
          <div className="mx-auto mt-6 flex h-44 w-44 items-center justify-center rounded-full" aria-hidden="true" style={{ background: `conic-gradient(${statusGradient})` }}>
            <div className="flex h-32 w-32 flex-col items-center justify-center rounded-full bg-white dark:bg-slate-800">
              <span className="text-3xl font-semibold">{number(statusTotal)}</span><span className="mt-1 text-xs text-slate-500 dark:text-slate-400">Aufträge</span>
            </div>
          </div>}
        <ul className="mt-6 space-y-3">
          {statuses.map((item) => <li key={item.label} className="flex items-center gap-3 text-sm">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="min-w-0 flex-1"><span className="font-medium">{item.label}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{item.detail}</span></span>
            <strong>{number(item.value)}</strong>
          </li>)}
        </ul>
        <p className="mt-5 text-xs leading-5 text-slate-500 dark:text-slate-400">Überfällige Aufträge werden nur dort gezählt, nicht zusätzlich unter Offen oder In Bearbeitung. Archivierte und stornierte Aufträge sind nicht enthalten. Die Bestandskennzahlen oben berücksichtigen dagegen alle Zeiträume.</p>
      </section>
    </div>

    <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
        <h2 className="text-lg font-semibold">Weitere Aktivitäten</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Verschiedene Vorgänge im gewählten Zeitraum – keine gemeinsamen Summen.</p>
        <ul className="mt-6 space-y-5">
          {activitySeries.map((item) => <li key={item.label}>
            <div className="flex items-baseline justify-between gap-3"><span className="text-sm font-medium">{item.label}</span><strong className="text-sm">{number(item.value)}</strong></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700" aria-hidden="true"><div className={`h-full rounded-full ${item.color}`} style={{ width: `${item.value / maxActivity * 100}%` }} /></div>
            <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">{item.detail}</p>
          </li>)}
        </ul>
        {activitySeries.every((item) => item.value === 0) && <p className="mt-5 text-sm text-slate-500 dark:text-slate-400">Für diesen Zeitraum liegen keine dieser Vorgänge vor.</p>}
      </section>

      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
      <div className="flex items-start gap-3"><span className="rounded-xl bg-teal-50 p-2 text-teal-700 dark:bg-teal-950 dark:text-teal-300"><Sparkles size={20} /></span><div>
        <h2 className="text-lg font-semibold">Geschätzte Zeitersparnis</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">E-Mail-Bearbeitung · keine tatsächliche Zeitmessung</p>
      </div></div>
      <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-300">
        Grundlage sind {number(analytics.analyzedEmails)} unterschiedliche E-Mails, die im Zeitraum eingegangen sind und aktuell mindestens eine erfolgreiche KI-Analyse besitzen. Mehrfache Analysen derselben E-Mail zählen einmal.
      </p>
      <form method="get" className="mt-5 grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="period" value={period} />
        <label className="text-sm font-medium">Manuelle Bearbeitung ohne Velto (Minuten je E-Mail)
          <input name="manual" inputMode="decimal" maxLength={6} defaultValue={manual} required className="mt-2 block h-11 w-full rounded-xl border border-slate-300 bg-white px-3 focus:border-teal-500 focus:outline-teal-500 dark:border-slate-600 dark:bg-slate-900" />
        </label>
        <label className="text-sm font-medium">Verbleibende menschliche Bearbeitung mit Velto (Minuten je E-Mail)
          <input name="remaining" inputMode="decimal" maxLength={6} defaultValue={remaining} required className="mt-2 block h-11 w-full rounded-xl border border-slate-300 bg-white px-3 focus:border-teal-500 focus:outline-teal-500 dark:border-slate-600 dark:bg-slate-900" />
        </label>
        <div className="sm:col-span-2"><button type="submit" className="min-h-11 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:bg-teal-600 dark:hover:bg-teal-500">Schätzung berechnen</button></div>
      </form>
      {estimate.state === "invalid" && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">Bitte beide Zeiten zwischen 0 und 480 Minuten mit höchstens zwei Nachkommastellen eingeben.</p>}
      {estimate.state === "valid" && <div className="mt-5 rounded-xl bg-slate-50 p-4 dark:bg-slate-900">
        <div className="space-y-3">
          {[{ label: "Manuell ohne Velto", value: estimate.before, color: "bg-slate-400" }, { label: "Mit Velto", value: estimate.after, color: "bg-emerald-500" }].map((item) => <div key={item.label}>
            <div className="flex justify-between gap-2 text-sm"><span>{item.label}</span><strong>{number(item.value, 2)} Min. / E-Mail</strong></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true"><div className={`h-full rounded-full ${item.color}`} style={{ width: `${item.value / Math.max(estimate.before, estimate.after, 1) * 100}%` }} /></div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{number(item.value * analytics.analyzedEmails, 2)} Minuten insgesamt · Annahme</p>
          </div>)}
        </div>
        <p className="mt-4 border-t border-slate-200 pt-4 font-semibold dark:border-slate-700">{estimate.minutes >= 0 ? "Geschätzte Ersparnis" : "Geschätzter Mehraufwand"}: {number(Math.abs(estimate.minutes), 2)} Minuten ({number(Math.abs(estimate.minutes) / 60, 2)} Stunden)</p>
        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">{number(analytics.analyzedEmails)} × ({number(estimate.before, 2)} − {number(estimate.after, 2)}) Minuten. Beide Zeitwerte sind Annahmen, keine Messwerte.</p>
      </div>}
      </section>
    </div>
    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-6">
      <div className="flex items-center gap-2"><Clock3 size={18} className="text-teal-600 dark:text-teal-400" /><h2 className="text-lg font-semibold">Weitere Kennzahlen</h2></div>
      <div className="mt-4 grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
        {cards.slice(4).map((card) => <article key={card.title} className="border-t border-slate-100 py-4 dark:border-slate-700">
          <div className="flex items-baseline justify-between gap-3"><h3 className="text-sm text-slate-600 dark:text-slate-300">{card.title}</h3><strong className="text-lg">{number(card.value)}</strong></div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.detail}</p>
        </article>)}
        <article className="border-t border-slate-100 py-4 dark:border-slate-700">
          <div className="flex items-baseline justify-between gap-3"><h3 className="text-sm text-slate-600 dark:text-slate-300">Durchschnittliche Auftragsdurchlaufzeit</h3><strong className="text-lg">{analytics.leadTime.hours === null ? "—" : `${number(analytics.leadTime.hours, 1)} Std.`}</strong></div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Von Anlage bis Abschluss; {number(analytics.leadTime.samples)} gültige aktuell abgeschlossene Aufträge.
            {analytics.leadTime.invalid > 0 && ` ${number(analytics.leadTime.invalid)} Aufträge mit ungültigen Zeiten ausgeschlossen.`}
          </p>
        </article>
      </div>
    </section>
    <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
      Abgeschlossene Aufträge zählen nach ihrem letzten Abschlusszeitpunkt und nur solange sie aktuell abgeschlossen sind.
      Berichte zählen nach Erstellungsdatum und aktuellem Status „eingereicht“ oder „freigegeben“.
      Vorschläge zählen erfolgreiche KI-Läufe, nicht versendete Antworten; wiederholte Läufe können mehrfach zählen.
      Analysierte E-Mails und Anfragen werden nach Empfangsdatum und ihrem heutigen Analyse- bzw. Klassifikationsstand gezählt.
      Gelöschte Datensätze fehlen; Kennzahlen sind keine unveränderliche historische Momentaufnahme.
    </p>
  </div>;
}
