import { revalidatePath } from "next/cache";
import Link from "next/link";
import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { Button } from "@/components/ui/button";

const propertySchema = z.object({
  customer_id: z.string().uuid(),
  name: z.string().trim().min(2),
  address: z.string().trim().optional(),
  property_type: z.string().trim().optional(),
  on_site_contact: z.string().trim().optional(),
  on_site_phone: z.string().trim().optional(),
  access_notes: z.string().trim().optional(),
  technical_information: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

async function createProperty(formData: FormData) {
  "use server";
  const parsed = propertySchema.safeParse({
    customer_id: formData.get("customer_id"),
    name: formData.get("name"),
    address: formData.get("address"),
    property_type: formData.get("property_type"),
    on_site_contact: formData.get("on_site_contact"),
    on_site_phone: formData.get("on_site_phone"),
    access_notes: formData.get("access_notes"),
    technical_information: formData.get("technical_information"),
    notes: formData.get("notes"),
  });
  if (!parsed.success) throw new Error("Ungültige Einsatzortdaten.");

  const { supabase, organizationId, user, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) throw new Error("Keine Berechtigung.");

  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .select("id")
    .eq("id", parsed.data.customer_id)
    .eq("organization_id", organizationId)
    .eq("is_archived", false)
    .maybeSingle();
  if (customerError || !customer) {
    throw new Error("Bitte wähle einen aktiven Kunden dieses Unternehmens.");
  }

  const { error } = await supabase.from("properties").insert({
    organization_id: organizationId,
    created_by: user.id,
    ...parsed.data,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/properties");
}

async function updateProperty(propertyId: string, formData: FormData) {
  "use server";

  const parsedId = z.string().uuid().safeParse(propertyId);
  const parsed = propertySchema.safeParse({
    customer_id: formData.get("customer_id"),
    name: formData.get("name"),
    address: formData.get("address"),
    property_type: formData.get("property_type"),
    on_site_contact: formData.get("on_site_contact"),
    on_site_phone: formData.get("on_site_phone"),
    access_notes: formData.get("access_notes"),
    technical_information: formData.get("technical_information"),
    notes: formData.get("notes"),
  });
  if (!parsedId.success || !parsed.success) {
    throw new Error("Ungültige Einsatzortdaten.");
  }

  const { supabase, organizationId, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) throw new Error("Keine Berechtigung.");

  const { data: existingProperty, error: existingPropertyError } = await supabase
    .from("properties")
    .select("customer_id")
    .eq("id", parsedId.data)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (existingPropertyError || !existingProperty) {
    throw new Error("Der Einsatzort konnte nicht gefunden werden.");
  }
  if (existingProperty.customer_id !== parsed.data.customer_id) {
    const { data: customer, error: customerError } = await supabase
      .from("customers")
      .select("id")
      .eq("id", parsed.data.customer_id)
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .maybeSingle();
    if (customerError || !customer) {
      throw new Error("Bitte wähle einen aktiven Kunden dieses Unternehmens.");
    }
  }

  const { data, error } = await supabase
    .from("properties")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("Could not update property", { code: error?.code });
    throw new Error("Der Einsatzort konnte nicht aktualisiert werden.");
  }
  revalidatePath("/properties");
  revalidatePath("/orders");
  revalidatePath(`/properties/${parsedId.data}`);
}

async function setPropertyArchived(propertyId: string, archived: boolean) {
  "use server";

  const parsedId = z.string().uuid().safeParse(propertyId);
  if (!parsedId.success || typeof archived !== "boolean") {
    throw new Error("Ungültige Einsatzortangabe.");
  }

  const { supabase, organizationId, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) throw new Error("Keine Berechtigung.");

  const { data, error } = await supabase
    .from("properties")
    .update({ is_archived: archived })
    .eq("id", parsedId.data)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    console.error("Could not change property archive state", { code: error?.code });
    throw new Error("Der Einsatzortstatus konnte nicht geändert werden.");
  }

  revalidatePath("/properties");
  revalidatePath("/orders");
  revalidatePath(`/properties/${parsedId.data}`);
}

export default async function PropertiesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; customerId?: string; status?: string }>;
}) {
  const { supabase, organizationId, role } = await requireOrganization();
  const query = await searchParams;
  const search = (query.search ?? "").trim().slice(0, 100).toLocaleLowerCase("de-DE");
  const status = ["active", "archived", "all"].includes(query.status ?? "")
    ? query.status
    : "active";
  const selectedCustomerId = z.string().uuid().safeParse(query.customerId ?? "");
  const [propertiesResult, customersResult] = await Promise.all([
    supabase
      .from("properties")
      .select("id,name,address,property_type,customer_id,on_site_contact,on_site_phone,access_notes,technical_information,notes,is_archived,customer:customers!properties_organization_customer_fkey(name)")
      .eq("organization_id", organizationId)
      .order("name"),
    supabase
      .from("customers")
      .select("id,name,is_archived")
      .eq("organization_id", organizationId)
      .order("name"),
  ]);

if (propertiesResult.error || customersResult.error) {
  console.error("Could not load properties", {
    propertiesError: propertiesResult.error
      ? {
          code: propertiesResult.error.code,
          message: propertiesResult.error.message,
          details: propertiesResult.error.details,
          hint: propertiesResult.error.hint,
        }
      : null,
    customersError: customersResult.error
      ? {
          code: customersResult.error.code,
          message: customersResult.error.message,
          details: customersResult.error.details,
          hint: customersResult.error.hint,
        }
      : null,
  });

  throw new Error("Einsatzorte oder Kundenzuordnungen konnten nicht geladen werden.");
}

  const activeCustomers = customersResult.data.filter((customer) => !customer.is_archived);
  const visibleProperties = (propertiesResult.data ?? []).filter((property) => {
    const customer = property.customer as unknown as { name: string } | null;
    const matchesStatus =
      status === "all" ||
      (status === "archived" ? property.is_archived : !property.is_archived);
    const matchesCustomer =
      !selectedCustomerId.success ||
      property.customer_id === selectedCustomerId.data;
    const matchesSearch = [
      property.name,
      property.address,
      property.property_type,
      property.on_site_contact,
      property.on_site_phone,
      customer?.name,
    ]
      .filter((value): value is string => Boolean(value))
      .some((value) => value.toLocaleLowerCase("de-DE").includes(search));
    return matchesStatus && matchesCustomer && matchesSearch;
  });
  const isManager = ["owner", "admin"].includes(role);

  return (
    <div className="p-5 md:p-8">
      <div className="mb-7">
        <p className="text-sm text-slate-500">Standorte</p>
        <h1 className="mt-1 text-2xl font-semibold">Einsatzorte</h1>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <form method="get" className="flex flex-wrap gap-2 border-b border-slate-100 p-4">
            <label className="sr-only" htmlFor="property-search">Einsatzorte suchen</label>
            <input
              id="property-search"
              name="search"
              type="search"
              maxLength={100}
              defaultValue={query.search ?? ""}
              placeholder="Einsatzort, Adresse oder Kunde"
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <label className="sr-only" htmlFor="property-customer">Nach Kunde filtern</label>
            <select
              id="property-customer"
              name="customerId"
              defaultValue={selectedCustomerId.success ? selectedCustomerId.data : ""}
              className="h-10 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">Alle Kunden</option>
              {customersResult.data.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}{customer.is_archived ? " (archiviert)" : ""}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="property-status">Einsatzortstatus filtern</label>
            <select
              id="property-status"
              name="status"
              defaultValue={status}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="active">Aktive</option>
              <option value="archived">Archivierte</option>
              <option value="all">Alle</option>
            </select>
            <Button type="submit" variant="secondary">Suchen</Button>
          </form>
          {isManager ? (
            <details
              open={selectedCustomerId.success && query.search === undefined && query.status === undefined && activeCustomers.some((customer) => customer.id === selectedCustomerId.data)}
              className="border-b border-slate-100 px-4 py-3"
            >
              <summary className="cursor-pointer text-sm font-medium text-slate-700">Neuen Einsatzort anlegen</summary>
              {!activeCustomers.length ? (
                <p className="mt-4 text-sm text-slate-500">Lege zuerst einen aktiven Kunden an.</p>
              ) : (
                <form action={createProperty} className="mt-4 grid max-w-3xl gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Kunde *
                    <select name="customer_id" required defaultValue={
                      selectedCustomerId.success && activeCustomers.some((customer) => customer.id === selectedCustomerId.data)
                        ? selectedCustomerId.data
                        : ""
                    } className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3">
                      <option value="" disabled>Kunde auswählen</option>
                      {activeCustomers.map((customer) => (
                        <option key={customer.id} value={customer.id}>{customer.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-sm font-medium">
                    Name des Einsatzorts *
                    <input name="name" required className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3" />
                  </label>
                  <label className="block text-sm font-medium">
                    Vollständige Adresse
                    <textarea name="address" rows={2} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </label>
                  <label className="block text-sm font-medium">
                    Art des Einsatzorts
                    <input name="property_type" className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3" />
                  </label>
                  <label className="block text-sm font-medium">
                    Ansprechpartner vor Ort
                    <input name="on_site_contact" className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3" />
                  </label>
                  <label className="block text-sm font-medium">
                    Telefon vor Ort
                    <input name="on_site_phone" className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3" />
                  </label>
                  <label className="block text-sm font-medium sm:col-span-2">
                    Zugangshinweise
                    <textarea name="access_notes" rows={3} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </label>
                  <label className="block text-sm font-medium sm:col-span-2">
                    Technische Informationen
                    <textarea name="technical_information" rows={3} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </label>
                  <label className="block text-sm font-medium sm:col-span-2">
                    Notizen
                    <textarea name="notes" rows={3} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </label>
                  <div className="sm:col-span-2">
                    <Button type="submit">Einsatzort speichern</Button>
                  </div>
                </form>
              )}
            </details>
          ) : (
            <p className="border-b border-slate-100 px-4 py-3 text-sm text-slate-500">
              Einsatzorte können nur von Ownern und Admins angelegt oder bearbeitet werden.
            </p>
          )}
          {!visibleProperties.length ? (
            <div className="px-5 py-12 text-center">
              <p className="font-medium">
                {search ? "Keine passenden Einsatzorte" : "Noch keine Einsatzorte"}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {visibleProperties.map((property) => (
                <article id={`property-${property.id}`} key={property.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/properties/${property.id}`} className="font-medium text-slate-900 underline">{property.name}</Link>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                      {property.is_archived ? "Archiviert" : "Aktiv"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {(property.customer as unknown as { name: string } | null)?.name ?? "Unbekannter Kunde"}
                    {property.address ? ` · ${property.address}` : ""}
                  </p>
                  {isManager && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                    <details>
                      <summary className="cursor-pointer text-sm font-medium text-slate-700">
                        Einsatzort bearbeiten
                      </summary>
                      <form action={updateProperty.bind(null, property.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                        <label className="text-sm font-medium">
                          Kunde *
                          <select name="customer_id" required defaultValue={property.customer_id} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3">
                            {customersResult.data
                              .filter((customer) => !customer.is_archived || customer.id === property.customer_id)
                              .map((customer) => (
                                <option key={customer.id} value={customer.id}>
                                  {customer.name}{customer.is_archived ? " (archiviert)" : ""}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label className="text-sm font-medium">
                          Name des Einsatzorts *
                          <input name="name" required defaultValue={property.name} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                        </label>
                        <label className="text-sm font-medium">
                          Vollständige Adresse
                          <textarea name="address" rows={2} defaultValue={property.address ?? ""} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                        </label>
                        <label className="text-sm font-medium">
                          Art des Einsatzorts
                          <input name="property_type" defaultValue={property.property_type ?? ""} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                        </label>
                        <label className="text-sm font-medium">
                          Ansprechpartner vor Ort
                          <input name="on_site_contact" defaultValue={property.on_site_contact ?? ""} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                        </label>
                        <label className="text-sm font-medium">
                          Telefon vor Ort
                          <input name="on_site_phone" defaultValue={property.on_site_phone ?? ""} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                        </label>
                        <label className="text-sm font-medium sm:col-span-2">
                          Zugangshinweise
                          <textarea name="access_notes" rows={3} defaultValue={property.access_notes ?? ""} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                        </label>
                        <label className="text-sm font-medium sm:col-span-2">
                          Technische Informationen
                          <textarea name="technical_information" rows={3} defaultValue={property.technical_information ?? ""} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                        </label>
                        <label className="text-sm font-medium sm:col-span-2">
                          Notizen
                          <textarea name="notes" rows={3} defaultValue={property.notes ?? ""} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                        </label>
                        <div className="sm:col-span-2">
                          <Button type="submit" variant="secondary">Änderungen speichern</Button>
                        </div>
                      </form>
                    </details>
                    <form action={setPropertyArchived.bind(null, property.id, !property.is_archived)}>
                      <Button type="submit" variant="secondary">
                        {property.is_archived ? "Reaktivieren" : "Archivieren"}
                      </Button>
                    </form>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
      </section>
    </div>
  );
}
