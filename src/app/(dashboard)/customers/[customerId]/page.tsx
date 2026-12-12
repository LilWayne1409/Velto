import Link from "next/link";
import { notFound } from "next/navigation";
import { RecordReportPhotos } from "@/components/work-reports/record-report-photos";
import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/format";
import { getOrganizationTimezone } from "@/lib/region";
import { customerDocumentsQuery } from "@/modules/customers/customer-documents";
import { customerReportsQuery } from "@/modules/customers/customer-reports";
import {
  CUSTOMER_PAGE_SIZE,
  customerPageHref,
  pageRange,
  parseCustomerPages,
  type CustomerPageKey,
  type CustomerPages,
} from "@/modules/customers/pagination";

const orderStatuses: Record<string, string> = {
  new: "Neu",
  in_progress: "In Bearbeitung",
  completed: "Erledigt",
  cancelled: "Storniert",
};

const reportStatuses: Record<string, string> = {
  draft: "Entwurf",
  submitted: "Eingereicht",
  approved: "Freigegeben",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Pagination({ customerId, pages, pageKey, hasMore, label }: {
  customerId: string;
  pages: CustomerPages;
  pageKey: CustomerPageKey;
  hasMore: boolean;
  label: string;
}) {
  const page = pages[pageKey];
  if (page === 1 && !hasMore) return null;
  return (
    <nav aria-label={`Seiten für ${label}`} className="mt-4 flex items-center gap-4 text-sm">
      {page > 1 && <Link className="text-slate-700 underline" href={customerPageHref(customerId, pages, pageKey, page - 1)}>Zurück</Link>}
      <span>Seite {page}</span>
      {hasMore && <Link className="text-slate-700 underline" href={customerPageHref(customerId, pages, pageKey, page + 1)}>Weiter</Link>}
    </nav>
  );
}

export default async function CustomerRecordPage({
  params,
  searchParams,
}: {
  params: Promise<{ customerId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { customerId } = await params;
  if (!z.string().uuid().safeParse(customerId).success) notFound();
  const pages = parseCustomerPages(await searchParams);
  if (!pages) notFound();

  const { supabase, organizationId, role } = await requireOrganization();
  const isManager = role === "owner" || role === "admin";
  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .select("id,name,customer_number,contact_name,email,phone,address,postal_code,city,country,notes,is_archived")
    .eq("organization_id", organizationId)
    .eq("id", customerId)
    .maybeSingle();

  if (customerError) {
    console.error("Could not load customer record", { code: customerError.code });
    throw new Error("Die Kundenakte konnte nicht geladen werden.");
  }
  if (!customer) notFound();

  const propertyRange = pageRange(pages.propertiesPage);
  const orderRange = pageRange(pages.ordersPage);
  const emailRange = pageRange(pages.emailsPage);
  const reportRange = pageRange(pages.reportsPage);
  const documentRange = pageRange(pages.documentsPage);
  const photoRange = pageRange(pages.photosPage);
  const [timezone, propertiesResult, ordersResult, emailsResult, reportsResult, documentsResult, photosResult] = await Promise.all([
    getOrganizationTimezone(supabase, organizationId),
    supabase.from("properties")
      .select("id,name,address,is_archived")
      .eq("organization_id", organizationId)
      .eq("customer_id", customerId)
      .order("name")
      .order("id")
      .range(propertyRange.start, propertyRange.end),
    supabase.from("orders")
      .select("id,order_number,title,status,created_at")
      .eq("organization_id", organizationId)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(orderRange.start, orderRange.end),
    supabase.from("emails")
      .select("id,subject,from_address,received_at")
      .eq("organization_id", organizationId)
      .eq("customer_id", customerId)
      .order("received_at", { ascending: false })
      .order("id", { ascending: false })
      .range(emailRange.start, emailRange.end),
    customerReportsQuery(supabase, organizationId, customerId)
      .range(reportRange.start, reportRange.end)
      .overrideTypes<{ id: string; report_date: string; status: string; order: { order_number: string } }[], { merge: false }>(),
    isManager
      ? customerDocumentsQuery(supabase, organizationId, customerId)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(documentRange.start, documentRange.end)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("work_report_media")
      .select("id,report_id,filename,mime_type,report:work_reports!inner(order:orders!work_reports_organization_order_fkey!inner(id))")
      .eq("organization_id", organizationId).eq("customer_id", customerId).eq("kind", "photo")
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(photoRange.start, photoRange.end),
  ]);
  const error = propertiesResult.error ?? ordersResult.error ?? emailsResult.error ?? reportsResult.error ?? documentsResult.error ?? photosResult.error;
  if (error || !propertiesResult.data || !ordersResult.data || !emailsResult.data || !reportsResult.data || !documentsResult.data || !photosResult.data) {
    console.error("Could not load customer record relations", { code: error?.code });
    throw new Error("Die zugeordneten Daten konnten nicht vollständig geladen werden.");
  }

  const properties = propertiesResult.data.slice(0, CUSTOMER_PAGE_SIZE);
  const orders = ordersResult.data.slice(0, CUSTOMER_PAGE_SIZE);
  const emails = emailsResult.data.slice(0, CUSTOMER_PAGE_SIZE);
  const reports = reportsResult.data.slice(0, CUSTOMER_PAGE_SIZE);
  const documents = documentsResult.data.slice(0, CUSTOMER_PAGE_SIZE);

  return (
    <div className="p-5 md:p-8">
      <Link href="/customers" className="text-sm text-slate-600 underline">Zurück zu Kunden</Link>
      <div className="mb-6 mt-4">
        <p className="text-sm text-slate-500">Kundenakte {customer.customer_number ? `· ${customer.customer_number}` : ""}</p>
        <h1 className="mt-1 text-2xl font-semibold">{customer.name}</h1>
        {customer.is_archived && <p className="mt-2 text-sm text-amber-800">Dieser Kunde ist archiviert.</p>}
      </div>
      {!isManager && (
        <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">
          Es werden nur Daten angezeigt, für die deine Rolle Zugriff hat. Dokumente sind hier Ownern und Admins vorbehalten.
        </p>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Kontaktdaten und Anschrift">
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">Ansprechpartner</dt><dd>{customer.contact_name || "Nicht hinterlegt"}</dd></div>
            <div><dt className="text-slate-500">Telefon</dt><dd>{customer.phone || "Nicht hinterlegt"}</dd></div>
            <div><dt className="text-slate-500">E-Mail</dt><dd className="break-all">{customer.email || "Nicht hinterlegt"}</dd></div>
            <div><dt className="text-slate-500">Anschrift</dt><dd className="whitespace-pre-line">{customer.address || customer.postal_code || customer.city ? [customer.address, [customer.postal_code, customer.city].filter(Boolean).join(" "), customer.country].filter(Boolean).join("\n") : "Nicht hinterlegt"}</dd></div>
          </dl>
          {isManager && <Link href={`/customers?status=all#customer-${customer.id}`} className="mt-4 inline-block text-sm text-slate-700 underline">Kundendaten in der Übersicht bearbeiten</Link>}
        </Section>
        {isManager && (
          <Section title="Interne Notizen">
            <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700">{customer.notes || "Keine Notizen hinterlegt."}</p>
          </Section>
        )}
        <Section title="Einsatzorte">
          {properties.length ? <ul className="mt-3 divide-y divide-slate-100">{properties.map((property) => (
            <li key={property.id} className="py-3 text-sm">
              <p className="font-medium"><Link href={`/properties/${property.id}`} className="underline">{property.name}</Link>{property.is_archived ? " · Archiviert" : ""}</p>
              <p className="mt-1 text-slate-500">{property.address || "Keine Anschrift hinterlegt"}</p>
            </li>
          ))}</ul> : <p className="mt-4 text-sm text-slate-500">{pages.propertiesPage > 1 ? "Auf dieser Seite sind keine Einsatzorte." : "Keine zugeordneten Einsatzorte."}</p>}
          <div id="propertiesPage"><Pagination customerId={customerId} pages={pages} pageKey="propertiesPage" hasMore={propertiesResult.data.length > CUSTOMER_PAGE_SIZE} label="Einsatzorte" /></div>
          <Link href="/properties" className="mt-3 inline-block text-sm text-slate-700 underline">Einsatzorte verwalten</Link>
        </Section>
        <Section title="Auftragsverlauf">
          {orders.length ? <ul className="mt-3 divide-y divide-slate-100">{orders.map((order) => (
            <li key={order.id} className="py-3 text-sm">
              <Link href={`/orders/${order.id}`} className="font-medium text-slate-900 underline">{order.order_number} · {order.title}</Link>
              <p className="mt-1 text-slate-500">{orderStatuses[order.status] ?? order.status} · {formatDate(order.created_at, timezone)}</p>
            </li>
          ))}</ul> : <p className="mt-4 text-sm text-slate-500">{pages.ordersPage > 1 ? "Auf dieser Seite sind keine Aufträge." : "Keine sichtbaren Aufträge."}</p>}
          <div id="ordersPage"><Pagination customerId={customerId} pages={pages} pageKey="ordersPage" hasMore={ordersResult.data.length > CUSTOMER_PAGE_SIZE} label="Aufträge" /></div>
        </Section>
        <Section title="E-Mail-Verlauf">
          {emails.length ? <ul className="mt-3 divide-y divide-slate-100">{emails.map((email) => (
            <li key={email.id} className="py-3 text-sm">
              <Link href={`/inbox/${email.id}`} className="font-medium text-slate-900 underline">{email.subject}</Link>
              <p className="mt-1 break-all text-slate-500">{email.from_address} · {formatDateTime(email.received_at, timezone)}</p>
            </li>
          ))}</ul> : <p className="mt-4 text-sm text-slate-500">{pages.emailsPage > 1 ? "Auf dieser Seite sind keine E-Mails." : "Keine sichtbar zugeordneten E-Mails."}</p>}
          <p className="mt-3 text-xs text-slate-500">Nur ausdrücklich zugeordnete E-Mails werden angezeigt.</p>
          <div id="emailsPage"><Pagination customerId={customerId} pages={pages} pageKey="emailsPage" hasMore={emailsResult.data.length > CUSTOMER_PAGE_SIZE} label="E-Mails" /></div>
        </Section>
        <Section title="Arbeitsberichte">
          {reports.length ? <ul className="mt-3 divide-y divide-slate-100">{reports.map((report) => (
            <li key={report.id} className="py-3 text-sm">
              <Link href={`/work-reports/${report.id}`} className="font-medium text-slate-900 underline">
                {formatDate(report.report_date)} · {report.order?.order_number}
              </Link>
              <p className="mt-1 text-slate-500">{reportStatuses[report.status] ?? report.status}</p>
            </li>
          ))}</ul> : <p className="mt-4 text-sm text-slate-500">{pages.reportsPage > 1 ? "Auf dieser Seite sind keine Arbeitsberichte." : "Keine sichtbaren Arbeitsberichte."}</p>}
          <p className="mt-3 text-xs text-slate-500">
            Hier erscheinen nur berechtigte Berichte zu Aufträgen, die du ebenfalls sehen darfst.
            Eigene Berichte ohne aktuellen Auftragszugriff können unter{" "}
            <Link href="/work-reports" className="underline">Arbeitsberichte</Link> weiterhin zugänglich sein.
          </p>
          <div id="reportsPage"><Pagination customerId={customerId} pages={pages} pageKey="reportsPage" hasMore={reportsResult.data.length > CUSTOMER_PAGE_SIZE} label="Arbeitsberichte" /></div>
        </Section>
        <Section title="Zugeordnete Berichtsfotos">
          <RecordReportPhotos photos={photosResult.data.slice(0, CUSTOMER_PAGE_SIZE)} />
          <p className="mt-3 text-xs text-slate-500">Nur ausdrücklich zugeordnete Fotos aus sichtbaren Berichten und Aufträgen.</p>
          <div id="photosPage"><Pagination customerId={customerId} pages={pages} pageKey="photosPage" hasMore={photosResult.data.length > CUSTOMER_PAGE_SIZE} label="Berichtsfotos" /></div>
        </Section>
        {isManager && (
          <Section title="Dokumente und Bilder">
            {documents.length ? <ul className="mt-3 divide-y divide-slate-100">{documents.map((document) => (
              <li key={document.id} className="py-3 text-sm">
                <p className="break-all font-medium">{document.filename}</p>
                <p className="mt-1 text-slate-500">{document.mime_type || "Dateityp unbekannt"} · {formatDate(document.created_at, timezone)}</p>
                <a href={`/api/customers/${customerId}/documents/${document.id}`} className="mt-1 inline-block text-slate-700 underline">Herunterladen</a>
              </li>
            ))}</ul> : <p className="mt-4 text-sm text-slate-500">{pages.documentsPage > 1 ? "Auf dieser Seite sind keine Dokumente." : "Keine zugeordneten Dokumente oder Bilder."}</p>}
            <p className="mt-3 text-xs text-slate-500">E-Mail-Anhänge stehen in der jeweiligen E-Mail.</p>
            <div id="documentsPage"><Pagination customerId={customerId} pages={pages} pageKey="documentsPage" hasMore={documentsResult.data.length > CUSTOMER_PAGE_SIZE} label="Dokumente" /></div>
          </Section>
        )}
      </div>
    </div>
  );
}
