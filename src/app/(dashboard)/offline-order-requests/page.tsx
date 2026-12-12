import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { requireOrganization } from "@/lib/auth";
import { getOrganizationTimezone } from "@/lib/region";
import { formatDateTime } from "@/lib/format";

const createOrderSchema = z.object({
  customerId: z.string().uuid(),
  propertyId: z.string().uuid().or(z.literal("")),
});

const rejectRequestSchema = z.object({
  reason: z.string().trim().max(500),
});

async function createOrderFromRequest(requestId: string, formData: FormData) {
  "use server";

  const parsed = createOrderSchema.safeParse({
    customerId: formData.get("customerId"),
    propertyId: formData.get("propertyId"),
  });
  if (!parsed.success) throw new Error("Bitte prüfe die ausgewählten Kunden- und Einsatzortangaben.");

  const { supabase, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) {
    throw new Error("Nur Owner und Admins können Offline-Anfragen in Aufträge umwandeln.");
  }

  const { data: orderId, error } = await supabase.rpc(
    "create_order_from_offline_request",
    {
      p_request_id: requestId,
      p_customer_id: parsed.data.customerId,
      p_property_id: parsed.data.propertyId || null,
    },
  );
  if (error || !orderId) {
    console.error("Could not create order from offline request", { code: error?.code });
    throw new Error(
      error?.code === "PGRST202"
        ? "Die Freigabefunktion fehlt noch. Führe Migration 011_offline_order_requests.sql aus."
        : "Auftrag konnte nicht erstellt werden. Prüfe Anfrage, Kunde und Einsatzort.",
    );
  }

  revalidatePath("/orders");
  revalidatePath("/offline-order-requests");
  redirect(`/orders/${orderId}`);
}

async function rejectOfflineRequest(requestId: string, formData: FormData) {
  "use server";

  const parsed = rejectRequestSchema.safeParse({ reason: formData.get("reason") });
  if (!parsed.success) throw new Error("Der Ablehnungsgrund ist zu lang.");

  const { supabase, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) {
    throw new Error("Nur Owner und Admins können Offline-Anfragen ablehnen.");
  }

  const { error } = await supabase.rpc("reject_offline_order_request", {
    p_request_id: requestId,
    p_reason: parsed.data.reason || null,
  });
  if (error) {
    console.error("Could not reject offline order request", { code: error.code });
    throw new Error(
      error.code === "PGRST202"
        ? "Die Freigabefunktion fehlt noch. Führe Migration 011_offline_order_requests.sql aus."
        : "Anfrage konnte nicht abgelehnt werden.",
    );
  }

  revalidatePath("/offline-order-requests");
}

const priorityLabels: Record<string, string> = {
  low: "Niedrig",
  normal: "Normal",
  high: "Hoch",
  urgent: "Dringend",
};

export default async function OfflineOrderRequestsPage() {
  const { supabase, organizationId, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) redirect("/orders");
  const timezone = await getOrganizationTimezone(supabase, organizationId);

  const [requestsResult, customersResult, propertiesResult] = await Promise.all([
    supabase
      .from("offline_order_requests")
      .select(
        "id,title,description,customer_name,property_address,contact_name,contact_phone,contact_email,requested_date,priority,created_at",
      )
      .eq("organization_id", organizationId)
      .eq("status", "pending_review")
      .order("created_at", { ascending: true }),
    supabase
      .from("customers")
      .select("id,name")
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .order("name"),
    supabase
      .from("properties")
      .select("id,name,address,customer_id")
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .order("name"),
  ]);

  if (requestsResult.error || customersResult.error || propertiesResult.error) {
    console.error("Could not load offline order requests", {
      code:
        requestsResult.error?.code ??
        customersResult.error?.code ??
        propertiesResult.error?.code,
    });
    throw new Error(
      requestsResult.error?.code === "42P01" || requestsResult.error?.code === "PGRST205"
        ? "Die Offline-Auftragsanfragen fehlen noch. Führe Migration 011_offline_order_requests.sql aus."
        : "Offline-Auftragsanfragen konnten nicht geladen werden.",
    );
  }

  return (
    <div className="p-5 md:p-8">
      <Link href="/orders" className="text-sm text-slate-500 hover:underline">
        Zurück zu Aufträgen
      </Link>
      <div className="mb-7 mt-4">
        <p className="text-sm text-slate-500">Prüfung durch Owner und Admin</p>
        <h1 className="mt-1 text-2xl font-semibold">Offline-Auftragsanfragen</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Synchronisierte Anfragen sind noch keine Aufträge. Ordne zuerst den
          bestehenden Kunden und optional einen dazugehörigen Einsatzort zu.
        </p>
      </div>

      {requestsResult.data.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-5 py-12 text-center">
          <p className="font-medium">Keine offenen Offline-Anfragen</p>
          <p className="mt-1 text-sm text-slate-500">
            Neue Anfragen erscheinen hier nach der manuellen Synchronisierung.
          </p>
        </section>
      ) : (
        <div className="space-y-5">
          {requestsResult.data.map((request) => (
            <article
              key={request.id}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{request.title}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Angegebener Kunde: {request.customer_name}
                    {request.property_address ? ` · ${request.property_address}` : ""}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                  Priorität: {priorityLabels[request.priority] ?? request.priority}
                </span>
              </div>

              {request.description && (
                <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700">
                  {request.description}
                </p>
              )}
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                {request.contact_name && (
                  <div>
                    <dt className="text-xs text-slate-500">Ansprechpartner</dt>
                    <dd className="mt-1">{request.contact_name}</dd>
                  </div>
                )}
                {request.contact_phone && (
                  <div>
                    <dt className="text-xs text-slate-500">Telefon</dt>
                    <dd className="mt-1">{request.contact_phone}</dd>
                  </div>
                )}
                {request.contact_email && (
                  <div>
                    <dt className="text-xs text-slate-500">E-Mail</dt>
                    <dd className="mt-1">{request.contact_email}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-slate-500">Eingegangen</dt>
                  <dd className="mt-1">{formatDateTime(request.created_at, timezone)}</dd>
                </div>
                {request.requested_date && (
                  <div>
                    <dt className="text-xs text-slate-500">Wunschtermin</dt>
                    <dd className="mt-1">{request.requested_date}</dd>
                  </div>
                )}
              </dl>

              <div className="mt-5 grid gap-5 border-t border-slate-100 pt-5 lg:grid-cols-[1fr_280px]">
                <form
                  action={createOrderFromRequest.bind(null, request.id)}
                  className="grid gap-4 sm:grid-cols-2"
                >
                  <label className="text-sm font-medium">
                    Bestehenden Kunden zuordnen *
                    <select
                      name="customerId"
                      required
                      defaultValue=""
                      className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
                    >
                      <option value="" disabled>
                        Kunde auswählen
                      </option>
                      {customersResult.data.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                          {customer.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm font-medium">
                    Zugehöriger Einsatzort
                    <select
                      name="propertyId"
                      defaultValue=""
                      className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
                    >
                      <option value="">Kein Einsatzort</option>
                      {propertiesResult.data.map((property) => (
                        <option key={property.id} value={property.id}>
                          {property.name}
                          {property.address ? ` · ${property.address}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="sm:col-span-2">
                    <Button type="submit" disabled={customersResult.data.length === 0}>
                      Auftrag erstellen
                    </Button>
                  </div>
                </form>

                <form
                  action={rejectOfflineRequest.bind(null, request.id)}
                  className="border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0"
                >
                  <label className="block text-sm font-medium">
                    Ablehnungsgrund (optional)
                    <textarea
                      name="reason"
                      maxLength={500}
                      rows={2}
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </label>
                  <Button type="submit" variant="danger">
                    Anfrage ablehnen
                  </Button>
                </form>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
