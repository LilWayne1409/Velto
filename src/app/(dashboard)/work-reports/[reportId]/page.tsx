import Link from "next/link";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PrintWorkReportButton } from "@/components/work-reports/print-work-report-button";
import { ReportMedia } from "@/components/work-reports/report-media";
import { requireOrganization } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/format";
import { getOrganizationTimezone } from "@/lib/region";
import { parseWorkTimes, workTimeInputValue } from "@/modules/work-reports/work-time";
import { mayModifyReportMedia } from "@/modules/work-reports/media";
import { CUSTOMER_PAGE_SIZE, pageRange, parseCustomerPages } from "@/modules/customers/pagination";

async function updateWorkTimes(reportId: string, formData: FormData) {
  "use server";
  if (!z.string().uuid().safeParse(reportId).success) throw new Error("Ungültiger Arbeitsbericht.");
  const { supabase, organizationId } = await requireOrganization();
  const timezone = await getOrganizationTimezone(supabase, organizationId);
  const { startedAt, endedAt } = parseWorkTimes(
    String(formData.get("work_started_at") ?? ""),
    String(formData.get("work_ended_at") ?? ""),
    timezone,
  );
  const { error } = await supabase.rpc("update_work_report_times", {
    p_organization_id: organizationId,
    p_report_id: reportId,
    p_started_at: startedAt,
    p_ended_at: endedAt,
  });
  if (error) {
    console.error("Could not update work report times", { code: error.code });
    throw new Error("Die Arbeitszeiten konnten nicht gespeichert werden. Prüfe deine Berechtigung und Migration 028.");
  }
  revalidatePath(`/work-reports/${reportId}`);
}

const reportStatusLabels: Record<string, string> = {
  draft: "Entwurf",
  submitted: "Eingereicht",
  approved: "Freigegeben",
};

export default async function WorkReportDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ reportId: string }>;
  searchParams: Promise<{ mediaPage?: string | string[] }>;
}) {
  const { reportId } = await params;
  if (!z.string().uuid().safeParse(reportId).success) notFound();
  const mediaPages = parseCustomerPages({ photosPage: (await searchParams).mediaPage });
  if (!mediaPages) notFound();
  const mediaRange = pageRange(mediaPages.photosPage);
  const { supabase, organizationId, user, role } = await requireOrganization();
  const { data: report, error: reportError } = await supabase
    .from("work_reports")
    .select(
      "id,order_id,employee_id,report_date,findings,work_performed,used_material,result,open_items,status,created_at,work_started_at,work_ended_at",
    )
    .eq("id", reportId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (reportError) {
    console.error("Could not load work report", { code: reportError.code });
    if (reportError.code === "42703" && reportError.message.includes("findings")) {
      throw new Error("Für die Arbeitsberichte fehlt Migration 027_work_report_findings.sql.");
    }
    if (reportError.code === "42703" && reportError.message.includes("work_")) {
      throw new Error("Für die Arbeitszeiten fehlt Migration 028_work_report_work_times.sql.");
    }
    throw new Error("Der Arbeitsbericht konnte nicht geladen werden.");
  }
  if (!report) notFound();

  const [timezone, organizationResult, orderResult, employeeResult, mediaResult] = await Promise.all([
    getOrganizationTimezone(supabase, organizationId),
    supabase
      .from("organizations")
      .select("name,email,phone,address")
      .eq("id", organizationId)
      .maybeSingle(),
    supabase
      .from("orders")
      .select("id,order_number,title,description,customer_id,property_id")
      .eq("id", report.order_id)
      .eq("organization_id", organizationId)
      .maybeSingle(),
    supabase
      .from("organization_members")
      .select("display_name")
      .eq("organization_id", organizationId)
      .eq("user_id", report.employee_id)
      .maybeSingle(),
    supabase.from("work_report_media").select("id,kind,filename,mime_type,created_at")
      .eq("organization_id", organizationId).eq("report_id", reportId)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(mediaRange.start, mediaRange.end),
  ]);

  if (
    organizationResult.error ||
    orderResult.error ||
    employeeResult.error ||
    mediaResult.error
  ) {
    console.error("Could not load work report context", {
      code:
        organizationResult.error?.code ??
        orderResult.error?.code ??
        employeeResult.error?.code ??
        mediaResult.error?.code,
    });
    throw new Error("Die Auftrags- und Unternehmensdaten konnten nicht geladen werden.");
  }

  const order = orderResult.data;
  const [customerResult, propertyResult] = await Promise.all([
    order?.customer_id
      ? supabase
          .from("customers")
          .select("name")
          .eq("id", order.customer_id)
          .eq("organization_id", organizationId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    order?.property_id
      ? supabase
          .from("properties")
          .select("name,address")
          .eq("id", order.property_id)
          .eq("organization_id", organizationId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (customerResult.error || propertyResult.error) {
    console.error("Could not load work report customer or property", {
      code: customerResult.error?.code ?? propertyResult.error?.code,
    });
    throw new Error("Kunden- oder Einsatzortdaten konnten nicht geladen werden.");
  }

  const organization = organizationResult.data;
  const employee = employeeResult.data;
  const customer = customerResult.data;
  const property = propertyResult.data;

  return (
    <div className="p-5 md:p-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/work-reports" className="text-sm text-slate-600 underline">
          Zurück zu Arbeitsberichten
        </Link>
        <PrintWorkReportButton />
      </div>

      <article
        id="printable-work-report"
        className="mx-auto max-w-4xl break-words rounded-xl border border-slate-200 bg-white p-6 shadow-sm md:p-10"
      >
        <header className="flex flex-wrap justify-between gap-8 border-b border-slate-200 pb-6">
          <div className="max-w-sm">
            <h1 className="text-2xl font-bold">
              {organization?.name ?? "Unternehmen"}
            </h1>
            {organization?.address && (
              <p className="mt-2 whitespace-pre-line text-sm text-slate-600">
                {organization.address}
              </p>
            )}
            {organization?.email && (
              <p className="mt-1 text-sm text-slate-600">{organization.email}</p>
            )}
            {organization?.phone && (
              <p className="mt-1 text-sm text-slate-600">{organization.phone}</p>
            )}
          </div>
          <div className="w-full min-w-0 sm:w-auto sm:min-w-52">
            <p className="text-xs uppercase tracking-wide text-slate-500">
              Arbeitsbericht
            </p>
            <p className="mt-1 text-xl font-semibold">
              {order?.order_number ?? "Auftrag"}
            </p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Berichtsdatum</dt>
                <dd>{formatDate(report.report_date)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">In Velto erfasst</dt>
                <dd>{formatDateTime(report.created_at, timezone)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Arbeitsbeginn</dt>
                <dd>{formatDateTime(report.work_started_at, timezone)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Arbeitsende</dt>
                <dd>{formatDateTime(report.work_ended_at, timezone)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Status</dt>
                <dd>{reportStatusLabels[report.status] ?? report.status}</dd>
              </div>
            </dl>
          </div>
        </header>

        <section className="mt-7 grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Auftrag
            </h2>
            <p className="mt-2 font-semibold">{order?.title ?? "Auftrag nicht verfügbar"}</p>
            {order?.description && (
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                {order.description}
              </p>
            )}
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Kunde und Einsatzort
            </h2>
            <p className="mt-2 font-semibold">{customer?.name ?? "Kein Kunde hinterlegt"}</p>
            {property?.name && <p className="mt-1 text-sm">{property.name}</p>}
            {property?.address && (
              <p className="mt-1 whitespace-pre-line text-sm text-slate-600">
                {property.address}
              </p>
            )}
          </div>
        </section>

        <section className="mt-8 space-y-6">
          {report.findings && (
            <div>
              <h2 className="text-sm font-semibold">Feststellungen und Schäden</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                {report.findings}
              </p>
            </div>
          )}
          <div>
            <h2 className="text-sm font-semibold">Ausgeführte Arbeiten</h2>
            <p className="mt-2 min-h-20 whitespace-pre-wrap text-sm leading-6 text-slate-700">
              {report.work_performed ?? "Keine Tätigkeitsbeschreibung"}
            </p>
          </div>
          {report.used_material && (
            <div>
              <h2 className="text-sm font-semibold">Verwendetes Material</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                {report.used_material}
              </p>
            </div>
          )}
          {report.result && (
            <div>
              <h2 className="text-sm font-semibold">Ergebnis</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                {report.result}
              </p>
            </div>
          )}
          {report.open_items && (
            <div>
              <h2 className="text-sm font-semibold">Weitere Maßnahmen und offene Punkte</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                {report.open_items}
              </p>
            </div>
          )}
        </section>

        <footer className="mt-14 grid gap-10 border-t border-slate-200 pt-8 text-sm sm:grid-cols-2">
          <div>
            <p className="mb-12 font-medium">
              Mitarbeiter: {employee?.display_name ?? "Unbekannt"}
            </p>
            <div className="border-t border-slate-400 pt-2 text-slate-500">
              Datum und Unterschrift Mitarbeiter
            </div>
          </div>
          <div>
            <div className="mb-12">&nbsp;</div>
            <div className="border-t border-slate-400 pt-2 text-slate-500">
              Bestätigung Kunde / Ansprechpartner
            </div>
          </div>
        </footer>
      </article>
      <ReportMedia reportId={reportId} media={(mediaResult.data ?? []).slice(0, CUSTOMER_PAGE_SIZE)}
        canModify={mayModifyReportMedia(role, user.id, report.employee_id, report.status)}
        canLinkCustomer={Boolean(order?.customer_id)} canLinkProperty={Boolean(order?.property_id)} />
      {(mediaPages.photosPage > 1 || (mediaResult.data?.length ?? 0) > CUSTOMER_PAGE_SIZE) && (
        <nav aria-label="Seiten für Berichtsfotos und Sprachnotizen" className="mx-auto mt-3 flex max-w-4xl items-center gap-4 text-sm print:hidden">
          {mediaPages.photosPage > 1 && <Link className="underline" href={`/work-reports/${reportId}?mediaPage=${mediaPages.photosPage - 1}`}>Zurück</Link>}
          <span>Seite {mediaPages.photosPage}</span>
          {(mediaResult.data?.length ?? 0) > CUSTOMER_PAGE_SIZE && <Link className="underline" href={`/work-reports/${reportId}?mediaPage=${mediaPages.photosPage + 1}`}>Weiter</Link>}
        </nav>
      )}
      {(role === "owner" || role === "admin" || (report.employee_id === user.id && report.status !== "approved")) && (
        <section className="mx-auto mt-5 max-w-4xl rounded-xl border border-slate-200 bg-white p-5 print:hidden">
          <h2 className="font-semibold">Arbeitszeiten nachtragen</h2>
          <p className="mt-1 text-sm text-slate-600">Die Eingaben gelten in der Unternehmenszeitzone {timezone}. Der Erfassungszeitpunkt bleibt unverändert.</p>
          <form action={updateWorkTimes.bind(null, reportId)} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Arbeitsbeginn
              <input type="datetime-local" name="work_started_at" defaultValue={workTimeInputValue(report.work_started_at, timezone)} className="mt-2 h-12 w-full min-w-0 rounded-lg border border-slate-300 px-3" />
            </label>
            <label className="text-sm font-medium">Arbeitsende
              <input type="datetime-local" name="work_ended_at" defaultValue={workTimeInputValue(report.work_ended_at, timezone)} className="mt-2 h-12 w-full min-w-0 rounded-lg border border-slate-300 px-3" />
            </label>
            <button type="submit" className="min-h-12 rounded-lg bg-slate-900 px-4 font-medium text-white sm:col-span-2">Arbeitszeiten speichern</button>
          </form>
        </section>
      )}
    </div>
  );
}
