import { revalidatePath } from "next/cache";
import Link from "next/link";
import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { offlineModeEnabled } from "@/lib/offline-mode";
import { orderCreateSchema } from "@/modules/orders/order-create-schema";
import { OrderCustomerPropertyFields } from "@/components/orders/order-customer-property-fields";
import { OrderPriorityBadge, OrderStatusBadge } from "@/components/orders/order-badges";

async function createOrder(formData: FormData) {
  "use server";
  const parsed = orderCreateSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    customer_id: formData.get("customer_id"),
    property_id: formData.get("property_id"),
    requested_date: formData.get("requested_date"),
    priority: formData.get("priority"),
  });
  if (!parsed.success) throw new Error("Ungültige Auftragsdaten.");

  const { supabase, organizationId, user, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) throw new Error("Keine Berechtigung.");

  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .select("id")
    .eq("id", parsed.data.customer_id)
    .eq("organization_id", organizationId)
    .eq("is_archived", false)
    .maybeSingle();
  if (customerError) {
    console.error("Could not validate order customer", { code: customerError.code });
    throw new Error("Der ausgewählte Kunde konnte nicht geprüft werden.");
  }
  if (!customer) {
    throw new Error("Bitte wähle einen aktiven Kunden dieses Unternehmens.");
  }

  if (parsed.data.property_id) {
    const { data: property, error: propertyError } = await supabase
      .from("properties")
      .select("id")
      .eq("id", parsed.data.property_id)
      .eq("organization_id", organizationId)
      .eq("customer_id", parsed.data.customer_id)
      .eq("is_archived", false)
      .maybeSingle();
    if (propertyError) {
      console.error("Could not validate order property", { code: propertyError.code });
      throw new Error("Der ausgewählte Einsatzort konnte nicht geprüft werden.");
    }
    if (!property) {
      throw new Error("Der Einsatzort muss zum ausgewählten Kunden gehören und aktiv sein.");
    }
  }

  const { count, error: countError } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId);
  if (countError || count === null) {
    console.error("Could not count orders", { code: countError?.code });
    throw new Error("Die Auftragsnummer konnte nicht ermittelt werden.");
  }
  const orderNumber = `AUF-${String(count + 1).padStart(5, "0")}`;

  const { data, error } = await supabase
    .from("orders")
    .insert({
      organization_id: organizationId,
      created_by: user.id,
      order_number: orderNumber,
      title: parsed.data.title,
      description: parsed.data.description,
      customer_id: parsed.data.customer_id,
      property_id: parsed.data.property_id || null,
      requested_date: parsed.data.requested_date || null,
      priority: parsed.data.priority,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Could not create order", { code: error.code });
    throw new Error(
      error.code === "23505"
        ? "Die Auftragsnummer ist bereits vergeben. Der Auftrag wurde nicht erstellt."
        : "Der Auftrag konnte nicht erstellt werden.",
    );
  }
  const { error: activityError } = await supabase.from("order_activities").insert({
    organization_id: organizationId,
    order_id: data.id,
    user_id: user.id,
    event_type: "Auftrag erstellt",
  });
  revalidatePath("/orders");
  revalidatePath("/dashboard");
  if (activityError) {
    console.error("Could not record order creation activity", {
      code: activityError.code,
      orderId: data.id,
    });
    throw new Error("Der Auftrag wurde erstellt, aber die Aktivität konnte nicht gespeichert werden.");
  }
}

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    status?: string;
    priority?: string;
    customerId?: string;
  }>;
}) {
  const { supabase, organizationId, role } = await requireOrganization();
  const query = await searchParams;
  const search = (query.search ?? "").trim().slice(0, 100).toLocaleLowerCase("de-DE");
  const statusOptions = ["all", "new", "in_progress", "completed", "cancelled"] as const;
  const priorityOptions = ["all", "low", "normal", "high", "urgent"] as const;
  const parsedStatus = z.enum(statusOptions).safeParse(query.status ?? "all");
  const parsedPriority = z.enum(priorityOptions).safeParse(query.priority ?? "all");
  const selectedCustomerId = z.string().uuid().safeParse(query.customerId ?? "");
  const status = parsedStatus.success ? parsedStatus.data : "all";
  const priority = parsedPriority.success ? parsedPriority.data : "all";
  const isManager = ["owner", "admin"].includes(role);
  const [ordersResult, customersResult, propertiesResult] = await Promise.all([
    supabase
      .from("orders")
      .select("id,order_number,title,status,priority,requested_date,customer_id,customer:customers!orders_organization_customer_fkey(name)")
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .order("created_at", { ascending: false }),
    supabase
      .from("customers")
      .select("id,name")
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .order("name"),
    supabase
      .from("properties")
      .select("id,name,customer_id")
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .order("name"),
  ]);

  if (ordersResult.error || customersResult.error || propertiesResult.error) {
    console.error("Could not load orders", {
      code:
        ordersResult.error?.code ??
        customersResult.error?.code ??
        propertiesResult.error?.code,
    });
    throw new Error("Aufträge oder Stammdaten konnten nicht geladen werden.");
  }

  const visibleOrders = (ordersResult.data ?? []).filter((order) => {
    const customer = order.customer as unknown as { name: string } | null;
    return (
      (status === "all" || order.status === status) &&
      (priority === "all" || order.priority === priority) &&
      (!selectedCustomerId.success || order.customer_id === selectedCustomerId.data) &&
      [order.order_number, order.title, customer?.name]
        .filter((value): value is string => Boolean(value))
        .some((value) => value.toLocaleLowerCase("de-DE").includes(search))
    );
  });

  return (
    <div className="p-5 md:p-8">
      <div className="mb-7">
        <p className="text-sm text-slate-500">Auftragsverwaltung</p>
        <h1 className="mt-1 text-2xl font-semibold">Aufträge</h1>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          <Link
            href="/offline-order-request.html"
            className="font-medium text-slate-900 underline"
          >
            {offlineModeEnabled
              ? "Offline-Auftragsanfrage erfassen"
              : "Vorhandene Offline-Entwürfe synchronisieren"}
          </Link>
          {isManager && (
            <Link
              href="/offline-order-requests"
              className="font-medium text-slate-900 underline"
            >
              Eingereichte Offline-Anfragen prüfen
            </Link>
          )}
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <form method="get" className="flex flex-wrap gap-2 border-b border-slate-100 p-4">
            <label className="sr-only" htmlFor="order-search">Aufträge suchen</label>
            <input
              id="order-search"
              name="search"
              type="search"
              maxLength={100}
              defaultValue={query.search ?? ""}
              placeholder="Auftragsnummer, Titel oder Kunde"
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <label className="sr-only" htmlFor="order-customer">Nach Kunde filtern</label>
            <select
              id="order-customer"
              name="customerId"
              defaultValue={selectedCustomerId.success ? selectedCustomerId.data : ""}
              className="h-10 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">Alle Kunden</option>
              {customersResult.data.map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.name}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="order-status">Auftragsstatus filtern</label>
            <select
              id="order-status"
              name="status"
              defaultValue={status}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="all">Alle Status</option>
              <option value="new">Neu</option>
              <option value="in_progress">In Bearbeitung</option>
              <option value="completed">Erledigt</option>
              <option value="cancelled">Abgebrochen</option>
            </select>
            <label className="sr-only" htmlFor="order-priority">Auftragspriorität filtern</label>
            <select
              id="order-priority"
              name="priority"
              defaultValue={priority}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="all">Alle Prioritäten</option>
              <option value="low">Niedrig</option>
              <option value="normal">Normal</option>
              <option value="high">Hoch</option>
              <option value="urgent">Dringend</option>
            </select>
            <Button type="submit" variant="secondary">Filtern</Button>
          </form>
          {isManager ? (
            <details className="border-b border-slate-100 px-4 py-3">
              <summary className="cursor-pointer text-sm font-medium text-slate-700">Neuen Auftrag anlegen</summary>
              {!customersResult.data?.length ? (
                <p className="mt-4 text-sm text-slate-500">Lege zuerst einen Kunden an.</p>
              ) : (
                <form action={createOrder} className="mt-4 max-w-3xl space-y-4">
                  <label className="block text-sm font-medium">
                    Auftragsname *
                    <input name="title" required className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3" />
                  </label>
                  <OrderCustomerPropertyFields
                    customers={customersResult.data}
                    properties={propertiesResult.data}
                    initialCustomerId={
                      selectedCustomerId.success &&
                      customersResult.data.some((customer) => customer.id === selectedCustomerId.data)
                        ? selectedCustomerId.data
                        : customersResult.data[0].id
                    }
                  />
                  <label className="block text-sm font-medium">
                    Gewünschter Termin
                    <input name="requested_date" type="date" className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3" />
                  </label>
                  <label className="block text-sm font-medium">
                    Priorität
                    <select name="priority" defaultValue="normal" className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3">
                      <option value="low">Niedrig</option>
                      <option value="normal">Normal</option>
                      <option value="high">Hoch</option>
                      <option value="urgent">Dringend</option>
                    </select>
                  </label>
                  <label className="block text-sm font-medium">
                    Beschreibung
                    <textarea name="description" rows={4} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </label>
                  <Button type="submit">Auftrag speichern</Button>
                </form>
              )}
            </details>
          ) : (
            <p className="border-b border-slate-100 px-4 py-3 text-sm text-slate-500">
              Owner und Admins legen Aufträge an. Du kannst eine neue Anfrage
              offline erfassen und zur Prüfung einreichen.
            </p>
          )}
          {!visibleOrders.length ? (
            <div className="px-5 py-12 text-center">
              <p className="font-medium">
                {search || status !== "all" || priority !== "all" || selectedCustomerId.success
                  ? "Keine passenden Aufträge"
                  : "Noch keine Aufträge"}
              </p>
              {!search && status === "all" && priority === "all" && !selectedCustomerId.success && isManager && (
                <p className="mt-1 text-sm text-slate-500">
                  Über „Neuen Auftrag anlegen“ kannst du den ersten Auftrag erstellen.
                </p>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {visibleOrders.map((order) => (
                <Link
                  key={order.id}
                  href={`/orders/${order.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50"
                >
                  <div>
                    <p className="text-xs text-slate-400">{order.order_number}</p>
                    <p className="mt-1 font-medium">{order.title}</p>
                    <p className="mt-1 text-sm text-slate-500">
                      {(order.customer as unknown as { name: string } | null)?.name ?? "Kein Kunde"}
                      {order.requested_date ? ` · Termin ${formatDate(order.requested_date)}` : ""}
                    </p>
                    <div className="mt-2"><OrderPriorityBadge priority={order.priority} /></div>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </Link>
              ))}
            </div>
          )}
      </section>
    </div>
  );
}
