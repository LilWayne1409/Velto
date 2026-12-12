import { revalidatePath } from "next/cache";
import Link from "next/link";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { requireOrganization } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { getOrganizationTimezone } from "@/lib/region";
import { matchesReportSearch, selectReportOrder, workReportSchema } from "@/modules/work-reports/report-entry";
import { parseReportTimeInputs, workTimeInputValue } from "@/modules/work-reports/work-time";
import { isExternalAiConfigured } from "@/modules/ai/providers/openai-compatible";
import { ReportAiAssistant } from "@/components/work-reports/report-ai-assistant";
import { WorkTimeFields } from "@/components/work-reports/work-time-fields";

async function submitWorkReport(formData: FormData) {
  "use server";

  const { supabase, organizationId, user } = await requireOrganization();
  const timezone = await getOrganizationTimezone(supabase, organizationId);
  const { startedAt, endedAt, reportDate } = parseReportTimeInputs({
    startDate: String(formData.get("work_start_date") ?? ""),
    startTime: String(formData.get("work_start_time") ?? ""),
    endDate: String(formData.get("work_end_date") ?? ""),
    endTime: String(formData.get("work_end_time") ?? ""),
    reportDate: String(formData.get("report_date") ?? ""),
  }, timezone);
  const parsed = workReportSchema.safeParse({
    order_id: formData.get("order_id"),
    report_date: reportDate,
    findings: formData.get("findings") ?? "",
    work_performed: formData.get("work_performed"),
    used_material: formData.get("used_material"),
    result: formData.get("result"),
    open_items: formData.get("open_items"),
  });
  if (!parsed.success) {
    throw new Error("Bitte prüfe Auftrag, Datum und ausgeführte Arbeiten.");
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id")
    .eq("id", parsed.data.order_id)
    .eq("organization_id", organizationId)
    .eq("is_archived", false)
    .neq("status", "cancelled")
    .maybeSingle();

  if (orderError) {
    console.error("Could not verify work report order", {
      code: orderError.code,
    });
    throw new Error("Der Auftrag konnte nicht geprüft werden.");
  }
  if (!order) throw new Error("Der Auftrag ist nicht verfügbar.");

  const { error } = await supabase.from("work_reports").insert({
    organization_id: organizationId,
    order_id: order.id,
    employee_id: user.id,
    report_date: parsed.data.report_date,
    work_started_at: startedAt,
    work_ended_at: endedAt,
    findings: parsed.data.findings || null,
    work_performed: parsed.data.work_performed,
    used_material: parsed.data.used_material || null,
    result: parsed.data.result || null,
    open_items: parsed.data.open_items || null,
    status: "submitted",
  });

  if (error) {
    console.error("Could not submit work report", { code: error.code });
    if ((error.code === "42703" || error.code === "PGRST204") && error.message.includes("findings")) {
      throw new Error("Für die Arbeitsberichte fehlt Migration 027_work_report_findings.sql.");
    }
    if ((error.code === "42703" || error.code === "PGRST204") && error.message.includes("work_")) {
      throw new Error("Für die Arbeitszeiten fehlt Migration 028_work_report_work_times.sql.");
    }
    throw new Error("Der Arbeitsbericht konnte nicht gespeichert werden.");
  }

  revalidatePath("/work-reports");
  revalidatePath("/orders");
  revalidatePath("/dashboard");
  revalidatePath(`/orders/${order.id}`);
}

async function approveWorkReport(reportId: string) {
  "use server";

  const { supabase, organizationId, user, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) {
    throw new Error("Nur Owner und Admins können Arbeitsberichte freigeben.");
  }

  const { data: report, error } = await supabase
    .from("work_reports")
    .update({
      status: "approved",
      approved_by: user.id,
      approved_at: new Date().toISOString(),
    })
    .eq("id", reportId)
    .eq("organization_id", organizationId)
    .eq("status", "submitted")
    .select("id,order_id")
    .single();

  if (error || !report) {
    console.error("Could not approve work report", { code: error?.code });
    throw new Error(
      "Der Arbeitsbericht konnte nicht freigegeben werden. Prüfe, ob er noch eingereicht ist.",
    );
  }

  revalidatePath("/work-reports");
  revalidatePath(`/orders/${report.order_id}`);
}

const reportStatusLabels: Record<string, string> = {
  draft: "Entwurf",
  submitted: "Eingereicht",
  approved: "Freigegeben",
};

export default async function WorkReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string; orderId?: string }>;
}) {
  const { supabase, organizationId, role } = await requireOrganization();
  const query = await searchParams;
  const search = (query.search ?? "").trim().slice(0, 100).toLocaleLowerCase("de-DE");
  const statusOptions = ["all", "draft", "submitted", "approved"] as const;
  const parsedStatus = z.enum(statusOptions).safeParse(query.status ?? "all");
  const status = parsedStatus.success ? parsedStatus.data : "all";
  const isManager = ["owner", "admin"].includes(role);
  const [reportsResult, ordersResult, timezone, reportAiResult] = await Promise.all([
    supabase
      .from("work_reports")
      .select(
        "id,order_id,report_date,status,findings,work_performed,used_material,result,open_items,order:orders!work_reports_organization_order_fkey(order_number,title)",
      )
      .eq("organization_id", organizationId)
      .order("report_date", { ascending: false }),
    supabase
      .from("orders")
      .select("id,order_number,title")
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false }),
    getOrganizationTimezone(supabase, organizationId),
    isManager ? supabase.from("organizations").select("external_work_report_ai_consent")
      .eq("id", organizationId).maybeSingle() : Promise.resolve(null),
  ]);

  const reportAiMigrationMissing = reportAiResult?.error?.code === "42703" || reportAiResult?.error?.code === "PGRST204";
  const reportAiLookupFailed = Boolean(reportAiResult && ((reportAiResult.error && !reportAiMigrationMissing) || (!reportAiResult.error && !reportAiResult.data)));
  if (reportAiLookupFailed) {
    console.error("Could not load work report AI consent", { code: reportAiResult?.error?.code });
  }
  if (reportsResult.error?.code === "42703" && reportsResult.error.message.includes("findings")) {
    return (
      <div className="p-5 md:p-8">
        <h1 className="text-2xl font-semibold">Arbeitsberichte</h1>
        <div role="alert" className="mt-7 max-w-3xl rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
          <h2 className="font-semibold">Datenbankmigration fehlt</h2>
          <p className="mt-2 text-sm">
            Für die Arbeitsberichte fehlt die Spalte für Feststellungen und Schäden.
            Bitte wende zuerst die Migration <code>027_work_report_findings.sql</code> im vorgesehenen
            Supabase-Projekt an und lade diese Seite danach erneut.
          </p>
        </div>
      </div>
    );
  }

  if (reportsResult.error || ordersResult.error) {
    console.error("Could not load work report page", {
      code: reportsResult.error?.code ?? ordersResult.error?.code,
    });
    throw new Error("Arbeitsberichte und verfügbare Aufträge konnten nicht geladen werden.");
  }

  const reports = reportsResult.data;
  const orders = ordersResult.data;
  const requestedOrder = selectReportOrder(query.orderId, orders);
  const visibleReports = reports.filter((report) => {
    const order = report.order as unknown as {
      order_number: string;
      title: string;
    } | null;
    return (
      (status === "all" || report.status === status) &&
      matchesReportSearch(search, report, order)
    );
  });

  return (
    <div className="p-5 md:p-8">
      <p className="text-sm text-slate-500">Auftragsdokumentation</p>
      <h1 className="mt-1 text-2xl font-semibold">Arbeitsberichte</h1>

      <section className="mt-7 rounded-xl border border-slate-200 bg-white p-4">
      <form method="get" className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="work-report-search">Arbeitsberichte suchen</label>
        <input
          id="work-report-search"
          name="search"
          type="search"
          maxLength={100}
          defaultValue={query.search ?? ""}
          placeholder="Auftragsnummer, Auftrag, Tätigkeit oder Feststellung"
          className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
        />
        <label className="sr-only" htmlFor="work-report-status">Berichtsstatus filtern</label>
        <select
          id="work-report-status"
          name="status"
          defaultValue={status}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="all">Alle Status</option>
          <option value="draft">Entwurf</option>
          <option value="submitted">Eingereicht</option>
          <option value="approved">Freigegeben</option>
        </select>
        <Button type="submit" variant="secondary">Filtern</Button>
      </form>
      </section>

      <section className="mt-7 max-w-3xl rounded-xl border border-slate-200 bg-white p-5">
        <details open={Boolean(query.orderId)}>
        <summary className="cursor-pointer font-semibold">Arbeitsbericht erstellen</summary>
        <p className="mt-1 text-sm text-slate-600">
          Mitarbeitende können Berichte für ihnen zugewiesene Aufträge einreichen.
          Owner und Admins sehen alle aktiven Aufträge.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          Kunde und Einsatzort ergeben sich aus dem ausgewählten Auftrag.
        </p>
        {requestedOrder.unavailable && (
          <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Der angefragte Auftrag ist nicht verfügbar oder dir nicht zugewiesen. Bitte wähle einen verfügbaren Auftrag.
          </p>
        )}
        {orders.length === 0 ? (
          <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            Es sind keine verfügbaren Aufträge vorhanden. Mitarbeitende benötigen
            eine Auftragszuweisung.
          </p>
        ) : (
          <form action={submitWorkReport} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium sm:col-span-2">
              Auftrag *
              <select
                name="order_id"
                required
                defaultValue={requestedOrder.orderId}
                className="mt-2 h-12 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3"
              >
                <option value="" disabled>
                  Auftrag auswählen
                </option>
                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    {order.order_number} · {order.title}
                  </option>
                ))}
              </select>
            </label>
            <WorkTimeFields timezone={timezone} today={workTimeInputValue(new Date().toISOString(), timezone).slice(0, 10)} />
            {isManager && <ReportAiAssistant configured={isExternalAiConfigured()} consent={reportAiResult?.data?.external_work_report_ai_consent === true} migrationMissing={reportAiMigrationMissing} lookupFailed={reportAiLookupFailed} />}
            <label className="text-sm font-medium sm:col-span-2">
              Feststellungen und Schäden
              <textarea
                name="findings"
                maxLength={5000}
                rows={3}
                placeholder="Was hast du vor Ort festgestellt?"
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="text-sm font-medium sm:col-span-2">
              Ausgeführte Arbeiten *
              <textarea
                name="work_performed"
                required
                minLength={3}
                maxLength={5000}
                rows={4}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="text-sm font-medium">
              Verwendetes Material
              <textarea
                name="used_material"
                maxLength={2000}
                rows={3}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="text-sm font-medium">
              Ergebnis
              <textarea
                name="result"
                maxLength={2000}
                rows={3}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="text-sm font-medium sm:col-span-2">
              Weitere Maßnahmen und offene Punkte
              <textarea
                name="open_items"
                maxLength={2000}
                rows={2}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" className="min-h-12">Arbeitsbericht einreichen</Button>
            </div>
          </form>
        )}
        </details>
      </section>

      <section className="mt-7 overflow-hidden rounded-xl border border-slate-200 bg-white break-words">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-semibold">Arbeitsberichte</h2>
        </div>
        {!visibleReports.length ? (
          <div className="px-5 py-12 text-center">
            <p className="font-medium">
              {reports.length ? "Keine passenden Arbeitsberichte" : "Noch keine Arbeitsberichte"}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleReports.map((report) => {
              const order = report.order as unknown as {
                order_number: string;
                title: string;
              } | null;
              return (
                <article key={report.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">
                        <Link
                          href={`/work-reports/${report.id}`}
                          className="hover:underline"
                        >
                          {order?.order_number ? `${order.order_number} · ` : ""}
                          {order?.title ?? "Auftrag"}
                        </Link>
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {formatDate(report.report_date)} ·{" "}
                        {reportStatusLabels[report.status] ?? report.status}
                      </p>
                    </div>
                    {isManager && report.status === "submitted" && (
                      <form action={approveWorkReport.bind(null, report.id)}>
                        <Button type="submit" variant="secondary">
                          Freigeben
                        </Button>
                      </form>
                    )}
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">
                    {report.work_performed ?? "Keine Tätigkeitsbeschreibung"}
                  </p>
                  {report.findings && (
                    <div className="mt-3 text-sm">
                      <p className="text-xs text-slate-500">Feststellungen und Schäden</p>
                      <p className="mt-1 whitespace-pre-wrap text-slate-700">{report.findings}</p>
                    </div>
                  )}
                  {(report.used_material || report.result || report.open_items) && (
                    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                      {report.used_material && (
                        <div>
                          <dt className="text-xs text-slate-500">Material</dt>
                          <dd className="mt-1 whitespace-pre-wrap">{report.used_material}</dd>
                        </div>
                      )}
                      {report.result && (
                        <div>
                          <dt className="text-xs text-slate-500">Ergebnis</dt>
                          <dd className="mt-1 whitespace-pre-wrap">{report.result}</dd>
                        </div>
                      )}
                      {report.open_items && (
                        <div>
                          <dt className="text-xs text-slate-500">Offene Punkte</dt>
                          <dd className="mt-1 whitespace-pre-wrap">{report.open_items}</dd>
                        </div>
                      )}
                    </dl>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
