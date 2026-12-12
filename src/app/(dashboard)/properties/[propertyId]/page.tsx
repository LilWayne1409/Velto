import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { RecordReportPhotos } from "@/components/work-reports/record-report-photos";
import { requireOrganization } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { getOrganizationTimezone } from "@/lib/region";
import {
  CUSTOMER_PAGE_SIZE,
  pageRange,
  parseCustomerPages,
  recordPageHref,
  type CustomerPageKey,
  type CustomerPages,
} from "@/modules/customers/pagination";
import { propertyDocumentsQuery, propertyReportsQuery } from "@/modules/properties/property-record";

const orderStatuses: Record<string, string> = {
  new: "Neu", in_progress: "In Bearbeitung", completed: "Erledigt", cancelled: "Storniert",
};
const reportStatuses: Record<string, string> = {
  draft: "Entwurf", submitted: "Eingereicht", approved: "Freigegeben",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-semibold">{title}</h2>{children}</section>;
}

function Pagination({ propertyId, pages, pageKey, hasMore, label }: {
  propertyId: string;
  pages: CustomerPages;
  pageKey: CustomerPageKey;
  hasMore: boolean;
  label: string;
}) {
  const page = pages[pageKey];
  if (page === 1 && !hasMore) return null;
  const href = (number: number) => recordPageHref(`/properties/${propertyId}`, pages, pageKey, number);
  return (
    <nav aria-label={`Seiten für ${label}`} className="mt-4 flex items-center gap-4 text-sm">
      {page > 1 && <Link className="text-slate-700 underline" href={href(page - 1)}>Zurück</Link>}
      <span>Seite {page}</span>
      {hasMore && <Link className="text-slate-700 underline" href={href(page + 1)}>Weiter</Link>}
    </nav>
  );
}

export default async function PropertyRecordPage({
  params,
  searchParams,
}: {
  params: Promise<{ propertyId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { propertyId } = await params;
  if (!z.string().uuid().safeParse(propertyId).success) notFound();
  const pages = parseCustomerPages(await searchParams);
  if (!pages) notFound();
  const { supabase, organizationId, role } = await requireOrganization();
  const isManager = role === "owner" || role === "admin";
  const { data: property, error: propertyError } = await supabase.from("properties")
    .select("id,customer_id,name,address,property_type,on_site_contact,on_site_phone,access_notes,technical_information,notes,is_archived")
    .eq("organization_id", organizationId)
    .eq("id", propertyId)
    .maybeSingle();
  if (propertyError) {
    console.error("Could not load property record", { code: propertyError.code });
    throw new Error("Der Einsatzort konnte nicht geladen werden.");
  }
  if (!property) notFound();

  const ordersRange = pageRange(pages.ordersPage);
  const reportsRange = pageRange(pages.reportsPage);
  const documentsRange = pageRange(pages.documentsPage);
  const photoRange = pageRange(pages.photosPage);
  const [timezone, customerResult, ordersResult, reportsResult, documentsResult, photosResult] = await Promise.all([
    getOrganizationTimezone(supabase, organizationId),
    supabase.from("customers").select("id,name,is_archived")
      .eq("organization_id", organizationId).eq("id", property.customer_id).maybeSingle(),
    supabase.from("orders").select("id,order_number,title,status,created_at")
      .eq("organization_id", organizationId).eq("property_id", propertyId)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(ordersRange.start, ordersRange.end),
    propertyReportsQuery(supabase, organizationId, propertyId)
      .range(reportsRange.start, reportsRange.end)
      .overrideTypes<{ id: string; report_date: string; status: string; order: { order_number: string } }[], { merge: false }>(),
    isManager
      ? propertyDocumentsQuery(supabase, organizationId, propertyId)
          .order("created_at", { ascending: false }).order("id", { ascending: false })
          .range(documentsRange.start, documentsRange.end)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("work_report_media")
      .select("id,report_id,filename,mime_type,report:work_reports!inner(order:orders!work_reports_organization_order_fkey!inner(id))")
      .eq("organization_id", organizationId).eq("property_id", propertyId).eq("kind", "photo")
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(photoRange.start, photoRange.end),
  ]);
  const error = customerResult.error ?? ordersResult.error ?? reportsResult.error ?? documentsResult.error ?? photosResult.error;
  if (error || !customerResult.data || !ordersResult.data || !reportsResult.data || !documentsResult.data || !photosResult.data) {
    console.error("Could not load property record relations", { code: error?.code });
    throw new Error("Die zugeordneten Daten des Einsatzorts konnten nicht vollständig geladen werden.");
  }
  const customer = customerResult.data;
  const orders = ordersResult.data.slice(0, CUSTOMER_PAGE_SIZE);
  const reports = reportsResult.data.slice(0, CUSTOMER_PAGE_SIZE);
  const documents = documentsResult.data.slice(0, CUSTOMER_PAGE_SIZE);

  return (
    <div className="p-5 md:p-8">
      <Link href="/properties" className="text-sm text-slate-600 underline">Zurück zu Einsatzorten</Link>
      <div className="mb-6 mt-4">
        <p className="text-sm text-slate-500">Einsatzort</p>
        <h1 className="mt-1 text-2xl font-semibold">{property.name}</h1>
        {property.is_archived && <p className="mt-2 text-sm text-amber-800">Dieser Einsatzort ist archiviert.</p>}
      </div>
      {!isManager && <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">Es werden nur Daten angezeigt, für die deine Rolle Zugriff hat. Dokumente sind hier Ownern und Admins vorbehalten.</p>}
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Standort und Ansprechpartner">
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">Kunde</dt><dd><Link className="underline" href={`/customers/${customer.id}`}>{customer.name}</Link>{customer.is_archived ? " · Archiviert" : ""}</dd></div>
            <div><dt className="text-slate-500">Art</dt><dd>{property.property_type || "Nicht hinterlegt"}</dd></div>
            <div><dt className="text-slate-500">Adresse</dt><dd className="whitespace-pre-line">{property.address || "Nicht hinterlegt"}</dd></div>
            <div><dt className="text-slate-500">Ansprechpartner vor Ort</dt><dd>{property.on_site_contact || "Nicht hinterlegt"}{property.on_site_phone ? ` · ${property.on_site_phone}` : ""}</dd></div>
          </dl>
          {isManager && <Link href={`/properties?status=all#property-${property.id}`} className="mt-4 inline-block text-sm text-slate-700 underline">Einsatzort in der Übersicht bearbeiten</Link>}
        </Section>
        {isManager && <Section title="Interne Informationen">
          <dl className="mt-4 grid gap-3 text-sm">
            <div><dt className="text-slate-500">Zugangshinweise</dt><dd className="whitespace-pre-wrap">{property.access_notes || "Nicht hinterlegt"}</dd></div>
            <div><dt className="text-slate-500">Technische Informationen</dt><dd className="whitespace-pre-wrap">{property.technical_information || "Nicht hinterlegt"}</dd></div>
            <div><dt className="text-slate-500">Interne Notizen</dt><dd className="whitespace-pre-wrap">{property.notes || "Keine Notizen hinterlegt."}</dd></div>
          </dl>
        </Section>}
        <Section title="Auftragsverlauf">
          {orders.length ? <ul className="mt-3 divide-y divide-slate-100">{orders.map((order) => <li key={order.id} className="py-3 text-sm">
            <Link href={`/orders/${order.id}`} className="font-medium text-slate-900 underline">{order.order_number} · {order.title}</Link>
            <p className="mt-1 text-slate-500">{orderStatuses[order.status] ?? order.status} · {formatDate(order.created_at, timezone)}</p>
          </li>)}</ul> : <p className="mt-4 text-sm text-slate-500">{pages.ordersPage > 1 ? "Auf dieser Seite sind keine Aufträge." : "Keine sichtbaren Aufträge."}</p>}
          <div id="ordersPage"><Pagination propertyId={propertyId} pages={pages} pageKey="ordersPage" hasMore={ordersResult.data.length > CUSTOMER_PAGE_SIZE} label="Aufträge" /></div>
        </Section>
        <Section title="Arbeitsberichte">
          {reports.length ? <ul className="mt-3 divide-y divide-slate-100">{reports.map((report) => <li key={report.id} className="py-3 text-sm">
            <Link href={`/work-reports/${report.id}`} className="font-medium text-slate-900 underline">{formatDate(report.report_date)} · {report.order.order_number}</Link>
            <p className="mt-1 text-slate-500">{reportStatuses[report.status] ?? report.status}</p>
          </li>)}</ul> : <p className="mt-4 text-sm text-slate-500">{pages.reportsPage > 1 ? "Auf dieser Seite sind keine Arbeitsberichte." : "Keine sichtbaren Arbeitsberichte."}</p>}
          <p className="mt-3 text-xs text-slate-500">Hier erscheinen nur berechtigte Berichte zu ebenfalls sichtbaren Aufträgen. Eigene Berichte ohne aktuellen Auftragszugriff können unter <Link href="/work-reports" className="underline">Arbeitsberichte</Link> weiterhin zugänglich sein.</p>
          <div id="reportsPage"><Pagination propertyId={propertyId} pages={pages} pageKey="reportsPage" hasMore={reportsResult.data.length > CUSTOMER_PAGE_SIZE} label="Arbeitsberichte" /></div>
        </Section>
        <Section title="Zugeordnete Berichtsfotos">
          <RecordReportPhotos photos={photosResult.data.slice(0, CUSTOMER_PAGE_SIZE)} />
          <p className="mt-3 text-xs text-slate-500">Nur ausdrücklich zugeordnete Fotos aus sichtbaren Berichten und Aufträgen.</p>
          <div id="photosPage"><Pagination propertyId={propertyId} pages={pages} pageKey="photosPage" hasMore={photosResult.data.length > CUSTOMER_PAGE_SIZE} label="Berichtsfotos" /></div>
        </Section>
        {isManager && <Section title="Dokumente und Fotos">
          {documents.length ? <ul className="mt-3 divide-y divide-slate-100">{documents.map((document) => <li key={document.id} className="py-3 text-sm">
            <p className="break-all font-medium">{document.filename}</p>
            <p className="mt-1 text-slate-500">{document.mime_type || "Dateityp unbekannt"} · {formatDate(document.created_at, timezone)}</p>
            <a href={`/api/properties/${propertyId}/documents/${document.id}`} className="mt-1 inline-block text-slate-700 underline">Herunterladen</a>
          </li>)}</ul> : <p className="mt-4 text-sm text-slate-500">{pages.documentsPage > 1 ? "Auf dieser Seite sind keine Dokumente." : "Keine zugeordneten Dokumente oder Fotos."}</p>}
          <div id="documentsPage"><Pagination propertyId={propertyId} pages={pages} pageKey="documentsPage" hasMore={documentsResult.data.length > CUSTOMER_PAGE_SIZE} label="Dokumente" /></div>
        </Section>}
      </div>
    </div>
  );
}
