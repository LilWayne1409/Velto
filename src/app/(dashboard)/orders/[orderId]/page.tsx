import { revalidatePath } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { getOrganizationTimezone } from "@/lib/region";
import { formatDate, formatDateTime, formatCurrency } from "@/lib/format";
import { OrderEditor } from "@/components/orders/order-editor";
import { OrderStatusForm } from "@/components/orders/order-status-form";
import { mayEditOrder, orderEditSchema, orderStatusSchema } from "@/modules/orders/order-edit-schema";
import { orderEditErrorMessage } from "@/modules/orders/order-edit-error";
import { OrderPriorityBadge, OrderStatusBadge } from "@/components/orders/order-badges";

const statusLabels: Record<string, string> = {
  new: "Neu", in_progress: "In Bearbeitung", completed: "Erledigt", cancelled: "Storniert",
};
const reportStatusLabels: Record<string, string> = {
  draft: "Entwurf", submitted: "Eingereicht", approved: "Freigegeben",
};

async function saveOrder(orderId: string, expectedUpdatedAt: string, formData: FormData) {
  "use server";
  const { supabase, organizationId, role } = await requireOrganization();
  if (!mayEditOrder(role)) return { error: "Nur Owner und Admins können Aufträge bearbeiten." };
  const parsed = orderEditSchema.safeParse({
    title: formData.get("title"), description: formData.get("description"),
    customer_id: formData.get("customer_id"), property_id: formData.get("property_id"),
    contact_name: formData.get("contact_name"), contact_phone: formData.get("contact_phone"),
    contact_email: formData.get("contact_email"), requested_date: formData.get("requested_date"),
    requested_time: formData.get("requested_time"), priority: formData.get("priority"),
    agreed_price: formData.get("agreed_price"), employee_ids: formData.getAll("employee_ids"),
  });
  if (!z.string().uuid().safeParse(orderId).success || !parsed.success) {
    return { error: "Bitte prüfe Titel, Kontaktdaten, Termin, Preis und Mitarbeitende. Eine Uhrzeit benötigt ein Datum; der Preis darf höchstens zwei Nachkommastellen haben." };
  }
  const { employee_ids, ...details } = parsed.data;
  const { error } = await supabase.rpc("edit_order_details", {
    p_organization_id: organizationId,
    p_order_id: orderId,
    p_expected_updated_at: expectedUpdatedAt,
    p_details: { ...details, agreed_price: details.agreed_price.replace(",", ".") },
    p_employee_ids: employee_ids,
  });
  if (error) {
    console.error("Could not save order details", { code: error.code });
    return { error: orderEditErrorMessage(error) };
  }
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath("/dashboard");
  revalidatePath("/work-reports");
  return {};
}

async function updateStatus(orderId: string, status: string) {
  "use server";
  const parsed = orderStatusSchema.safeParse(status);
  if (!z.string().uuid().safeParse(orderId).success || !parsed.success) return { error: "Ungültiger Status oder Auftrag." };
  const { supabase, organizationId } = await requireOrganization();
  const { error } = await supabase.rpc("update_order_status", {
    p_order_id: orderId, p_organization_id: organizationId, p_status: parsed.data,
  });
  if (error) {
    console.error("Could not update order status and history", { code: error.code });
    return { error: error.code === "PGRST202"
      ? "Die Status-Historie fehlt noch. Bitte Migration 009 anwenden."
      : "Status und Verlauf konnten nicht gemeinsam gespeichert werden." };
  }
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath("/dashboard");
  return {};
}

type TimelineEvent = { id: string; createdAt: string; description: string; detail?: string; actor?: string; href?: string };

export default async function OrderDetailPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const { supabase, organizationId, role } = await requireOrganization();
  const isManager = mayEditOrder(role);
  const timezone = await getOrganizationTimezone(supabase, organizationId);
  const { data: order, error: orderError } = await supabase.from("orders").select(`
    *, customer:customers!orders_organization_customer_fkey(name),
    property:properties!orders_organization_property_customer_fkey(name,address)
  `).eq("id", orderId).eq("organization_id", organizationId).maybeSingle();
  if (orderError) {
    console.error("Could not load order details", { code: orderError.code });
    throw new Error("Der Auftrag konnte nicht geladen werden.");
  }
  if (!order) notFound();

  const [history, activities, reports, members, assignments, emails, documents, media, customers, properties] = await Promise.all([
    supabase.from("order_status_history").select("id,from_status,to_status,changed_by,created_at")
      .eq("organization_id", organizationId).eq("order_id", orderId).order("created_at", { ascending: false }),
    supabase.from("order_activities").select("id,event_type,metadata,user_id,created_at")
      .eq("organization_id", organizationId).eq("order_id", orderId).order("created_at", { ascending: false }),
    supabase.from("work_reports").select("id,employee_id,report_date,status,created_at")
      .eq("organization_id", organizationId).eq("order_id", orderId).order("created_at", { ascending: false }),
    supabase.from("organization_members").select("user_id,display_name,is_active,role:roles(key)")
      .eq("organization_id", organizationId).order("display_name"),
    supabase.from("order_assignments").select("user_id")
      .eq("organization_id", organizationId).eq("order_id", orderId),
    supabase.from("emails").select("id,subject,received_at")
      .eq("organization_id", organizationId).eq("order_id", orderId).order("received_at", { ascending: false }),
    isManager ? supabase.from("documents").select("id,filename,uploaded_by,created_at")
      .eq("organization_id", organizationId).eq("order_id", orderId).order("created_at", { ascending: false }) : Promise.resolve(null),
    supabase.from("work_report_media").select("id,kind,uploaded_by,created_at,report_id")
      .eq("organization_id", organizationId).eq("order_id", orderId).order("created_at", { ascending: false }),
    isManager ? supabase.from("customers").select("id,name,is_archived").eq("organization_id", organizationId).order("name") : Promise.resolve(null),
    isManager ? supabase.from("properties").select("id,name,customer_id,is_archived").eq("organization_id", organizationId).order("name") : Promise.resolve(null),
  ]);
  const failure = [history, activities, reports, members, assignments, emails, documents, media, customers, properties]
    .find((result) => result?.error);
  if (failure?.error) {
    console.error("Could not load order details and timeline", { code: failure.error.code });
    throw new Error("Die Auftragsdaten und die Chronik konnten nicht vollständig geladen werden.");
  }

  const memberNames = new Map((members.data ?? []).map((member) => [member.user_id, member.display_name || "Unbenanntes Mitglied"]));
  const actor = (id: string | null) => id ? memberNames.get(id) ?? "Nicht mehr im Unternehmen" : undefined;
  const assignedIds = new Set((assignments.data ?? []).map((assignment) => assignment.user_id));
  const employeeOptions = (members.data ?? []).filter((member) => {
    const memberRole = member.role as unknown as { key: string } | null;
    return (member.is_active && memberRole?.key === "employee") || assignedIds.has(member.user_id);
  }).map((member) => ({
    userId: member.user_id, name: member.display_name || "Unbenannter Mitarbeiter",
    active: Boolean(member.is_active && (member.role as unknown as { key: string } | null)?.key === "employee"),
    assigned: assignedIds.has(member.user_id),
  }));
  const customer = order.customer as unknown as { name: string } | null;
  const property = order.property as unknown as { name: string; address: string | null } | null;
  const migrationReady = Object.prototype.hasOwnProperty.call(order, "requested_time");
  const timeline: TimelineEvent[] = [
    ...(history.data ?? []).map((event) => ({
      id: `status-${event.id}`, createdAt: event.created_at, description: "Status geändert",
      detail: `${statusLabels[event.from_status ?? ""] ?? "—"} → ${statusLabels[event.to_status] ?? event.to_status}`,
      actor: actor(event.changed_by),
    })),
    ...(activities.data ?? []).filter((event) => event.event_type !== "Auftragsstatus geändert").map((event) => {
      const metadata = event.metadata && typeof event.metadata === "object" ? event.metadata as Record<string, unknown> : {};
      const fields = Array.isArray(metadata.fields) ? metadata.fields.filter((value): value is string => typeof value === "string") : [];
      const details = fields.length ? [fields.join(", ")] : [];
      if (fields.includes("Termin")) {
        const appointment = (date: unknown, time: unknown) =>
          typeof date === "string" ? `${formatDate(date)}${typeof time === "string" ? ` · ${time.slice(0, 5)} Uhr` : ""}` : "Nicht vereinbart";
        details.push(`Termin: ${appointment(metadata.previous_date, metadata.previous_time)} → ${appointment(metadata.requested_date, metadata.requested_time)}`);
      }
      if (fields.includes("Preis")) {
        const amount = (value: unknown) => typeof value === "number"
          ? formatCurrency(value, typeof metadata.currency === "string" ? metadata.currency : "EUR")
          : "Nicht vereinbart";
        details.push(`Preis: ${amount(metadata.previous_price)} → ${amount(metadata.agreed_price)}`);
      }
      let detail = details.length ? details.join(" · ") : undefined;
      if (typeof metadata.employee_id === "string") detail = actor(metadata.employee_id);
      return { id: `activity-${event.id}`, createdAt: event.created_at, description: event.event_type, detail, actor: actor(event.user_id) };
    }),
    ...(reports.data ?? []).map((report) => ({
      id: `report-${report.id}`, createdAt: report.created_at, description: "Arbeitsbericht erfasst",
      detail: `Arbeitstag ${formatDate(report.report_date)}`, actor: actor(report.employee_id), href: `/work-reports/${report.id}`,
    })),
    ...(emails.data ?? []).map((email) => ({
      id: `email-${email.id}`, createdAt: email.received_at, description: "E-Mail eingegangen",
      detail: email.subject, href: `/inbox/${email.id}`,
    })),
    ...(documents?.data ?? []).map((document) => ({
      id: `document-${document.id}`, createdAt: document.created_at, description: "Dokument hinzugefügt",
      detail: document.filename, actor: actor(document.uploaded_by),
    })),
    ...(media.data ?? []).map((item) => ({
      id: `media-${item.id}`, createdAt: item.created_at,
      description: item.kind === "photo" ? "Foto hinzugefügt" : "Sprachnotiz hinzugefügt",
      actor: actor(item.uploaded_by), href: `/work-reports/${item.report_id}`,
    })),
  ];
  if (!(activities.data ?? []).some((event) => event.event_type === "Auftrag erstellt")) {
    timeline.push({ id: "created", createdAt: order.created_at, description: "Auftrag erstellt", actor: actor(order.created_by) });
  }
  timeline.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const card = "rounded-2xl border border-slate-200 bg-white p-5 sm:p-6";
  return <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
    <Link href="/orders" className="text-sm font-medium text-slate-600 hover:underline">← Alle Aufträge</Link>
    <header className="mt-5 flex flex-wrap items-start justify-between gap-5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-500">{order.order_number}</p>
        <h1 className="mt-1 break-words text-2xl font-semibold text-slate-900 sm:text-3xl">{order.title}</h1>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
          <OrderStatusBadge status={order.status} />
          <OrderPriorityBadge priority={order.priority} />
          {order.is_archived && <span className="rounded-full bg-slate-100 px-3 py-1.5 text-slate-700">Archiviert</span>}
        </div>
      </div>
    </header>

    <Link href={`/reminders?orderId=${encodeURIComponent(order.id)}`} className="mt-4 inline-block text-sm font-medium text-slate-700 underline">Erinnerung für diesen Auftrag erstellen</Link>

    {isManager && <div className="mt-4">
      {migrationReady ? <OrderEditor order={order} customers={customers?.data ?? []} properties={properties?.data ?? []} employees={employeeOptions} save={saveOrder} />
        : <p role="alert" className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Die Auftragsbearbeitung und gewünschte Uhrzeit benötigen Migration 031_order_detail_editing.sql. Bestehende Aufträge und der Status bleiben weiterhin sichtbar.</p>}
    </div>}

    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className={card}>
        <h2 className="text-lg font-semibold">Auftragsübersicht</h2>
        <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
          <div><dt className="text-xs text-slate-500">Kunde</dt><dd className="mt-1 break-words text-sm font-medium">
            {customer && order.customer_id ? <Link className="underline" href={`/customers/${order.customer_id}`}>{customer.name}</Link> : "Nicht zugeordnet"}</dd></div>
          <div><dt className="text-xs text-slate-500">Ansprechpartner</dt><dd className="mt-1 break-words text-sm font-medium">{order.contact_name || "Nicht angegeben"}</dd>
            {(order.contact_phone || order.contact_email) && <dd className="mt-1 break-all text-xs text-slate-600">{[order.contact_phone, order.contact_email].filter(Boolean).join(" · ")}</dd>}</div>
          <div><dt className="text-xs text-slate-500">Einsatzort</dt><dd className="mt-1 break-words text-sm font-medium">
            {property && order.property_id ? <Link className="underline" href={`/properties/${order.property_id}`}>{property.name}</Link> : "Nicht zugeordnet"}</dd>
            {property?.address && <dd className="mt-1 text-xs text-slate-600">{property.address}</dd>}</div>
          <div><dt className="text-xs text-slate-500">Gewünschter Termin</dt><dd className="mt-1 text-sm font-medium">{order.requested_date ? `${formatDate(order.requested_date)}${order.requested_time ? ` · ${order.requested_time.slice(0, 5)} Uhr (${timezone})` : ""}` : "Nicht vereinbart"}</dd></div>
          <div><dt className="text-xs text-slate-500">Vereinbarter Preis</dt><dd className="mt-1 text-sm font-medium">{order.agreed_price === null ? "Nicht vereinbart" : formatCurrency(order.agreed_price, order.currency)}</dd></div>
          <div><dt className="text-xs text-slate-500">Zugewiesene Mitarbeitende</dt><dd className="mt-1 text-sm font-medium">{assignedIds.size ? Array.from(assignedIds).map((id) => actor(id)).join(", ") : "Keine Zuweisung"}</dd>
            {!isManager && <dd className="mt-1 text-xs text-slate-500">Du siehst deine eigenen Zuweisungen.</dd>}</div>
        </dl>
        {order.description && <div className="mt-6 border-t border-slate-100 pt-5"><h3 className="text-sm font-semibold">Beschreibung</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">{order.description}</p></div>}
      </section>
      <aside className={`${card} h-fit`}>
        <h2 className="font-semibold">Status verwalten</h2>
        <p className="mt-1 text-sm text-slate-600">Änderungen werden in der Chronik festgehalten.</p>
        <OrderStatusForm orderId={order.id} status={order.status} update={updateStatus} />
      </aside>
    </div>

    <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Arbeitsberichte <span className="text-sm font-normal text-slate-500">({reports.data?.length ?? 0})</span></h2>
          {!order.is_archived && order.status !== "cancelled" && <Link href={`/work-reports?orderId=${encodeURIComponent(order.id)}`} className="text-sm font-medium text-slate-700 underline">+ Arbeitsbericht erstellen</Link>}
        </div>
        {!reports.data?.length ? <p className="mt-5 text-sm text-slate-500">Zu diesem Auftrag gibt es noch keine sichtbaren Arbeitsberichte.</p>
          : <ul className="mt-4 divide-y divide-slate-100">{reports.data.map((report) => <li key={report.id}>
            <Link href={`/work-reports/${report.id}`} className="block rounded-lg py-3 hover:bg-slate-50">
              <span className="text-sm font-medium">Arbeitsbericht · {formatDate(report.report_date)}</span>
              <span className="mt-1 block text-xs text-slate-500">{actor(report.employee_id)} · {reportStatusLabels[report.status] ?? report.status}</span>
            </Link></li>)}</ul>}
        {!isManager && <p className="mt-3 text-xs text-slate-500">Angezeigt werden die für dich sichtbaren Berichte.</p>}
      </section>
      <section className={card}>
        <h2 className="text-lg font-semibold">Auftragschronik</h2>
        {!timeline.length ? <p className="mt-5 text-sm text-slate-500">Noch keine Aktivitäten dokumentiert.</p>
          : <ol className="mt-4 space-y-0">{timeline.map((event) => <li key={event.id} className="relative border-l border-slate-200 pb-5 pl-5 last:pb-0">
            <span className="absolute -left-1.5 top-1.5 h-3 w-3 rounded-full border-2 border-white bg-slate-400" />
            {event.href ? <Link href={event.href} className="text-sm font-medium underline">{event.description}</Link> : <p className="text-sm font-medium">{event.description}</p>}
            {event.detail && <p className="mt-1 break-words text-sm text-slate-600">{event.detail}</p>}
            <p className="mt-1 text-xs text-slate-500">{formatDateTime(event.createdAt, timezone)}{event.actor ? ` · ${event.actor}` : ""}</p>
          </li>)}</ol>}
      </section>
    </div>
  </div>;
}
