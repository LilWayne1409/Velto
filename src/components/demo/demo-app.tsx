"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { BarChart3, BriefcaseBusiness, Building2, ClipboardCheck, LayoutDashboard, Mail, Users } from "lucide-react";
import { customerName, customers, demoMetrics, demoTrend, emails, orders, periodLabels, reports, siteName, sites, type DemoOrder, type DemoPeriod } from "@/modules/demo/demo-data";

type View = "dashboard" | "analytics" | "inbox" | "orders" | "customers" | "sites" | "reports";
const navigation = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "inbox", label: "Posteingang", icon: Mail },
  { id: "orders", label: "Aufträge", icon: BriefcaseBusiness },
  { id: "customers", label: "Kunden", icon: Users },
  { id: "sites", label: "Einsatzorte", icon: Building2 },
  { id: "reports", label: "Arbeitsberichte", icon: ClipboardCheck },
] as const;
const panel = "rounded-xl border border-slate-200 bg-white";
const button = "min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50";
const primary = "min-h-10 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800";
const date = (value: string) => value.split("-").reverse().join(".");

function Status({ status }: { status: string }) {
  const tone = status === "Erledigt" ? "bg-emerald-50 text-emerald-700" : status === "In Bearbeitung" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-700";
  return <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{status}</span>;
}

function Charts({ period, analyzedIds }: { period: DemoPeriod; analyzedIds: string[] }) {
  const m = demoMetrics(period, analyzedIds);
  const statuses = ["Neu", "In Bearbeitung", "Erledigt"] as const;
  const counts = statuses.map((status) => m.periodOrders.filter((order) => order.status === status).length);
  const total = m.periodOrders.length;
  const blueEnd = total ? counts[0] / total * 100 : 0;
  const amberEnd = total ? (counts[0] + counts[1]) / total * 100 : 0;
  const activity = [
    { label: "Eingegangene Anfragen", value: m.periodEmails.length },
    { label: "Analysierte E-Mails", value: m.analyzed },
    { label: "KI-Antwortvorschläge", value: m.analyzed },
    { label: "Arbeitsberichte", value: m.reports },
  ];
  const maxActivity = Math.max(1, ...activity.map((item) => item.value));
  const trend = demoTrend(period);
  const maxTrend = Math.max(1, ...trend.flatMap((item) => [item.created, item.completed]));
  return <div className="grid gap-4 lg:grid-cols-2">
    <section className={`${panel} p-5`}>
      <h2 className="font-semibold">Auftragsentwicklung</h2>
      <p className="mt-1 text-xs text-slate-500">Ereignisse im gewählten Zeitraum</p>
      <p className="mt-3 text-xs text-slate-500">Blau: neu · Grün: abgeschlossen</p>
      <div className="mt-4 space-y-3">{trend.map((item) => <div key={item.label}>
        <div className="mb-1 flex justify-between gap-2 text-xs"><span>{item.label}</span><span>{item.created} neu · {item.completed} abgeschlossen</span></div>
        <div className="space-y-1"><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-blue-500" style={{ width: `${item.created / maxTrend * 100}%` }} /></div><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${item.completed / maxTrend * 100}%` }} /></div></div>
      </div>)}</div>
    </section>
    <section className={`${panel} p-5`}>
      <h2 className="font-semibold">Auftragsstatus</h2>
      <p className="mt-1 text-xs text-slate-500">Aktueller Status der im Zeitraum angelegten Aufträge</p>
      <div className="mt-4 flex flex-wrap items-center gap-6">
        <div role="img" aria-label={`Aufträge gesamt: ${total}`} className="grid h-28 w-28 place-items-center rounded-full" style={{ background: total ? `conic-gradient(#3b82f6 0% ${blueEnd}%, #f59e0b ${blueEnd}% ${amberEnd}%, #10b981 ${amberEnd}% 100%)` : "#e2e8f0" }}>
          <div className="grid h-20 w-20 place-items-center rounded-full bg-white text-xl font-semibold">{total}</div>
        </div>
        <ul className="space-y-2 text-sm">{statuses.map((status, index) => <li key={status} className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${["bg-blue-500", "bg-amber-500", "bg-emerald-500"][index]}`} />{status}: {counts[index]}</li>)}</ul>
      </div>
    </section>
    <section className={`${panel} p-5`}>
      <h2 className="font-semibold">Aktivitäten</h2>
      <div className="mt-4 space-y-3">{activity.map((item) => <div key={item.label}>
        <div className="flex justify-between gap-2 text-sm"><span>{item.label}</span><strong>{item.value}</strong></div>
        <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-violet-500" style={{ width: `${item.value / maxActivity * 100}%` }} /></div>
      </div>)}</div>
    </section>
    <section className={`${panel} p-5`}>
      <h2 className="font-semibold">Geschätzte Zeitersparnis</h2>
      <p className="mt-1 text-xs leading-5 text-slate-500">Beispielannahme pro analysierter E-Mail: 15 Minuten manuell, 5 Minuten mit Velto. Keine tatsächliche Zeitmessung.</p>
      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex justify-between"><dt>Manuell</dt><dd>{m.analyzed * 15} Min.</dd></div>
        <div className="flex justify-between"><dt>Mit Velto</dt><dd>{m.analyzed * 5} Min.</dd></div>
        <div className="flex justify-between border-t border-slate-100 pt-3 font-semibold"><dt>Geschätzte Ersparnis</dt><dd>{m.savedMinutes} Min.</dd></div>
      </dl>
    </section>
  </div>;
}

function OrderDetail({ order, close }: { order: DemoOrder; close: () => void }) {
  return <section className={`${panel} p-5`}>
    <button className="text-sm font-medium underline" onClick={close}>Zur Auftragsliste</button>
    <p className="mt-4 text-sm text-slate-500">{order.id}</p>
    <h2 className="mt-1 text-xl font-semibold">{order.title}</h2>
    <div className="mt-3 flex flex-wrap gap-2"><Status status={order.status} /><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs">Priorität: {order.priority}</span></div>
    <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
      <div><dt className="text-slate-500">Kunde</dt><dd className="mt-1 font-medium">{customerName(order.customerId)}</dd></div>
      <div><dt className="text-slate-500">Einsatzort</dt><dd className="mt-1 font-medium">{siteName(order.siteId)}</dd></div>
      <div><dt className="text-slate-500">Erstellt</dt><dd className="mt-1">{date(order.created)}</dd></div>
      <div><dt className="text-slate-500">Beschreibung</dt><dd className="mt-1">{order.description}</dd></div>
    </dl>
  </section>;
}

export function DemoApp({ reportPhotoAvailable }: { reportPhotoAvailable: boolean }) {
  const [view, setView] = useState<View>("dashboard");
  const [period, setPeriod] = useState<DemoPeriod>("all");
  const [analyzedIds, setAnalyzedIds] = useState(() => emails.filter((email) => email.initiallyAnalyzed).map((email) => email.id));
  const [emailId, setEmailId] = useState("e1");
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState("Alle");
  const [orderId, setOrderId] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [siteId, setSiteId] = useState<string | null>(null);
  const [reportId, setReportId] = useState("B-002");
  const selectedOrder = orders.find((order) => order.id === orderId);
  const selectedCustomer = customers.find((customer) => customer.id === customerId);
  const selectedSite = sites.find((site) => site.id === siteId);
  const selectedEmail = emails.find((email) => email.id === emailId) ?? emails[0];
  const selectedReport = reports.find((report) => report.id === reportId) ?? reports[0];
  const allMetrics = demoMetrics("all", analyzedIds);
  const changeView = (next: View) => { setView(next); setOrderId(null); setCustomerId(null); setSiteId(null); };
  const openOrder = (id: string) => { setView("orders"); setOrderId(id); };
  const cards = [
    { label: "Aufträge gesamt", value: orders.length }, { label: "Offene Aufträge", value: orders.filter((o) => o.status !== "Erledigt").length },
    { label: "Abgeschlossene Aufträge", value: orders.filter((o) => o.status === "Erledigt").length }, { label: "Neue Kundenanfragen", value: emails.length - analyzedIds.length },
    { label: "Analysierte E-Mails", value: allMetrics.analyzed }, { label: "KI-Antwortvorschläge", value: allMetrics.analyzed },
    { label: "Arbeitsberichte", value: reports.length }, { label: "Zeitersparnis (geschätzt)", value: `${allMetrics.savedMinutes} Min.` },
  ];

  return <div className="min-h-screen bg-slate-50 text-slate-900 md:grid md:grid-cols-[230px_minmax(0,1fr)]">
    <aside className="bg-slate-950 text-white md:sticky md:top-0 md:flex md:h-dvh md:flex-col">
      <div className="flex items-center justify-between gap-2 px-5 py-5"><span className="font-semibold">Velto Scope <span className="ml-1 rounded bg-emerald-500 px-2 py-1 text-xs text-slate-950">Demo</span></span><Link href="/" className="text-xs text-slate-300 underline md:hidden">Website</Link></div>
      <nav aria-label="Demo-Navigation" className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:min-h-0 md:flex-1 md:space-y-1 md:overflow-y-auto">
        {navigation.map((item) => <button key={item.id} onClick={() => changeView(item.id)} aria-current={view === item.id ? "page" : undefined} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm ${view === item.id ? "bg-slate-800 text-white" : "text-slate-300 hover:bg-slate-800"}`}>
          <item.icon className="h-4 w-4" aria-hidden="true" />{item.label}
        </button>)}
      </nav>
      <div className="hidden border-t border-white/10 px-5 py-4 text-xs text-slate-400 md:block">Aktuelles Unternehmen<p className="mt-1 text-sm text-white">Musterbetrieb Service GmbH</p><Link href="/" className="mt-4 inline-block underline">Zur Website</Link></div>
    </aside>
    <main className="min-w-0 p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm text-slate-500">Musterbetrieb Service GmbH · Demo</p><h1 className="mt-1 text-2xl font-semibold">{navigation.find((item) => item.id === view)?.label}</h1></div><Link href="/register" className={primary}>Konto erstellen</Link></div>

      {view === "dashboard" && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card) => <div key={card.label} className={`${panel} p-4`}><p className="text-2xl font-semibold">{card.value}</p><p className="mt-1 text-sm text-slate-500">{card.label}</p></div>)}</div>
        <div className="mt-5 grid gap-4 xl:grid-cols-2"><section className={`${panel} p-5`}><h2 className="font-semibold">Neueste Aufträge</h2><ul className="mt-3 divide-y divide-slate-100">{orders.slice(0, 3).map((order) => <li key={order.id}><button className="flex w-full items-center justify-between gap-3 py-3 text-left" onClick={() => openOrder(order.id)}><span><span className="block text-sm font-medium">{order.title}</span><span className="text-xs text-slate-500">{order.id} · {customerName(order.customerId)}</span></span><Status status={order.status} /></button></li>)}</ul></section>
          <section className={`${panel} p-5`}><h2 className="font-semibold">Letzte Aktivitäten</h2><p className="mt-4 text-sm text-slate-600">Neue Anfrage: {emails[0].subject}</p><p className="mt-3 text-sm text-slate-600">Arbeitsbericht {reports[0].id} eingereicht</p><button className="mt-4 text-sm font-medium underline" onClick={() => changeView("inbox")}>Posteingang öffnen</button></section></div>
        <div className="mt-5"><Charts period="all" analyzedIds={analyzedIds} /></div>
      </>}

      {view === "analytics" && <><div className="mb-5 flex flex-wrap items-end gap-4"><label className="text-sm font-medium">Zeitraum<select value={period} onChange={(event) => setPeriod(event.target.value as DemoPeriod)} className="mt-1 block min-h-10 rounded-lg border border-slate-300 bg-white px-3">{Object.entries(periodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><p className="text-xs text-slate-500">Beispielzeitraum bis 06.12.2026</p></div><Charts period={period} analyzedIds={analyzedIds} /></>}

      {view === "inbox" && <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section className={`${panel} overflow-hidden`}><h2 className="border-b border-slate-100 p-4 font-semibold">Eingegangene Anfragen</h2>{emails.map((email) => <button key={email.id} onClick={() => { setEmailId(email.id); setAnalysisOpen(false); setDraftOpen(false); }} aria-pressed={emailId === email.id} className={`block w-full border-b border-slate-100 p-4 text-left last:border-0 ${emailId === email.id ? "bg-emerald-50" : "hover:bg-slate-50"}`}><span className="block text-sm font-medium">{email.subject}</span><span className="text-xs text-slate-500">{email.from} · {date(email.date)} · {analyzedIds.includes(email.id) ? "Analysiert" : "Neu"}</span></button>)}</section>
        <section className={`${panel} p-5`}><h2 className="text-lg font-semibold">{selectedEmail.subject}</h2><p className="mt-2 text-sm text-slate-500">{selectedEmail.from} · {selectedEmail.address} · {date(selectedEmail.date)}</p><p className="mt-5 whitespace-pre-line text-sm leading-7 text-slate-700">{selectedEmail.body}</p>
          <div className="mt-5 flex flex-wrap gap-2">{!analyzedIds.includes(emailId) ? <button className={primary} onClick={() => { setAnalyzedIds((ids) => [...ids, emailId]); setAnalysisOpen(true); }}>Anfrage analysieren</button> : <button className={button} onClick={() => setAnalysisOpen((open) => !open)}>{analysisOpen ? "KI-Analyse schließen" : "KI-Analyse öffnen"}</button>}</div>
          {analysisOpen && analyzedIds.includes(emailId) && <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm"><h3 className="font-semibold">KI-Analyse</h3><dl className="mt-3 grid gap-3 sm:grid-cols-2">
            <div><dt className="text-slate-500">Zusammenfassung</dt><dd>{selectedEmail.subject} · Bitte um Prüfung und Terminplanung.</dd></div>
            <div><dt className="text-slate-500">Anfrageart</dt><dd>Neue Auftragsanfrage</dd></div>
            <div><dt className="text-slate-500">Priorität</dt><dd>Normal · kein dringender Termin genannt</dd></div>
            <div><dt className="text-slate-500">Erkannter Kunde</dt><dd>{customerName(selectedEmail.customerId)}</dd></div>
            <div><dt className="text-slate-500">Vorgeschlagener Einsatzort</dt><dd>{siteName(selectedEmail.siteId)}</dd></div>
            <div><dt className="text-slate-500">Fehlende Informationen</dt><dd>Konkreter Termin und Kosten</dd></div>
          </dl><button className={`${button} mt-4`} onClick={() => setDraftOpen((open) => !open)}>{draftOpen ? "Auftragsentwurf schließen" : "Auftragsentwurf ansehen"}</button>
          {draftOpen && <div className="mt-3 rounded-lg bg-white p-4"><p className="font-semibold">{selectedEmail.subject}</p><p className="mt-2 text-slate-600">{selectedEmail.body}</p><p className="mt-2 text-xs text-slate-500">Vorschlag zur Prüfung · Kein Auftrag angelegt</p></div>}</div>}
        </section>
      </div>}

      {view === "orders" && (selectedOrder ? <OrderDetail order={selectedOrder} close={() => setOrderId(null)} /> : <section className={`${panel} overflow-hidden`}><div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4"><label className="text-sm">Status <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="ml-2 min-h-10 rounded-lg border border-slate-300 bg-white px-3"><option>Alle</option><option>Neu</option><option>In Bearbeitung</option><option>Erledigt</option></select></label></div><ul className="divide-y divide-slate-100">{orders.filter((order) => statusFilter === "Alle" || order.status === statusFilter).map((order) => <li key={order.id}><button className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left hover:bg-slate-50" onClick={() => setOrderId(order.id)}><span><span className="block text-xs text-slate-500">{order.id}</span><span className="block font-medium">{order.title}</span><span className="text-sm text-slate-500">{customerName(order.customerId)} · {siteName(order.siteId)} · Priorität {order.priority}</span></span><Status status={order.status} /></button></li>)}</ul></section>)}

      {view === "customers" && (selectedCustomer ? <section className={`${panel} p-5`}><button onClick={() => setCustomerId(null)} className="text-sm underline">Zur Kundenübersicht</button><h2 className="mt-4 text-xl font-semibold">{selectedCustomer.name}</h2><p className="mt-2 text-sm text-slate-600">{selectedCustomer.contact} · {selectedCustomer.email}</p><h3 className="mt-6 font-semibold">Einsatzorte</h3>{sites.filter((site) => site.customerId === selectedCustomer.id).map((site) => <button key={site.id} className="mt-2 block text-sm underline" onClick={() => { setView("sites"); setSiteId(site.id); }}>{site.name}</button>)}<h3 className="mt-6 font-semibold">Aufträge</h3>{orders.filter((order) => order.customerId === selectedCustomer.id).map((order) => <button key={order.id} className="mt-2 block text-sm underline" onClick={() => openOrder(order.id)}>{order.id} · {order.title}</button>)}{!orders.some((order) => order.customerId === selectedCustomer.id) && <p className="mt-2 text-sm text-slate-500">Noch keine Aufträge vorhanden.</p>}</section> : <section className={`${panel} divide-y divide-slate-100`}>{customers.map((customer) => <button key={customer.id} onClick={() => setCustomerId(customer.id)} className="block w-full px-5 py-4 text-left hover:bg-slate-50"><span className="block font-medium">{customer.name}</span><span className="text-sm text-slate-500">{customer.contact} · Kundenakte öffnen</span></button>)}</section>)}

      {view === "sites" && (selectedSite ? <section className={`${panel} p-5`}><button onClick={() => setSiteId(null)} className="text-sm underline">Zu den Einsatzorten</button><h2 className="mt-4 text-xl font-semibold">{selectedSite.name}</h2><p className="mt-2 text-sm text-slate-600">{selectedSite.address} · {customerName(selectedSite.customerId)}</p><h3 className="mt-6 font-semibold">Zugeordnete Aufträge</h3>{orders.filter((order) => order.siteId === selectedSite.id).map((order) => <button key={order.id} onClick={() => openOrder(order.id)} className="mt-2 block text-sm underline">{order.id} · {order.title}</button>)}{!orders.some((order) => order.siteId === selectedSite.id) && <p className="mt-2 text-sm text-slate-500">Noch keine Aufträge vorhanden.</p>}</section> : <section className={`${panel} divide-y divide-slate-100`}>{sites.map((site) => <button key={site.id} onClick={() => setSiteId(site.id)} className="block w-full px-5 py-4 text-left hover:bg-slate-50"><span className="block font-medium">{site.name}</span><span className="text-sm text-slate-500">{customerName(site.customerId)} · {site.address}</span></button>)}</section>)}

      {view === "reports" && <div className="grid items-start gap-4 lg:grid-cols-[1fr_2fr]"><section className={`${panel} divide-y divide-slate-100`}>{reports.map((report) => <button key={report.id} onClick={() => setReportId(report.id)} aria-pressed={reportId === report.id} className={`block w-full p-4 text-left ${reportId === report.id ? "bg-emerald-50" : "hover:bg-slate-50"}`}><span className="block font-medium">{report.id} · {report.orderId}</span><span className="text-xs text-slate-500">{report.employee} · {date(report.date)}</span></button>)}</section><section className={`${panel} p-5`}><h2 className="text-lg font-semibold">Arbeitsbericht {selectedReport.id}</h2><p className="mt-1 text-sm text-slate-500">{selectedReport.employee} · {date(selectedReport.date)}</p><dl className="mt-5 space-y-4 text-sm"><div><dt className="font-semibold">Feststellungen</dt><dd className="mt-1 text-slate-600">{selectedReport.findings}</dd></div><div><dt className="font-semibold">Ausgeführte Arbeiten</dt><dd className="mt-1 text-slate-600">{selectedReport.work}</dd></div><div><dt className="font-semibold">Verwendetes Material</dt><dd className="mt-1 text-slate-600">{selectedReport.material}</dd></div></dl><div className="mt-5 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4"><p className="font-semibold text-sm">Fotodokumentation</p>{reportPhotoAvailable && selectedReport.id === "B-002" ? <figure className="mt-3"><Image src="/images/demo/bericht-leuchte.webp" alt="Beispielfoto einer Leuchte" width={1200} height={800} className="h-auto w-full max-w-sm rounded-lg" /><figcaption className="mt-2 text-xs text-slate-500">Beispielfoto</figcaption></figure> : <p className="mt-1 text-sm text-slate-500">Für dieses Demo-Beispiel ist kein Foto hinterlegt.</p>}</div><button onClick={() => openOrder(selectedReport.orderId)} className="mt-5 text-sm underline">Auftrag öffnen</button></section></div>}

    </main>
  </div>;
}
