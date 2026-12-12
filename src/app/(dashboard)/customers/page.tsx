import { revalidatePath } from "next/cache";
import Link from "next/link";
import { z } from "zod";
import { requireOrganization } from "@/lib/auth";
import { Button } from "@/components/ui/button";

const customerSchema = z.object({
  name: z.string().trim().min(2),
  contact_name: z.string().trim().optional(),
  email: z.string().email().or(z.literal("")),
  phone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  customer_number: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

async function createCustomer(formData: FormData) {
  "use server";

  const parsed = customerSchema.safeParse({
    name: formData.get("name"),
    contact_name: formData.get("contact_name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    customer_number: formData.get("customer_number"),
    notes: formData.get("notes"),
  });
  if (!parsed.success) throw new Error("Ungültige Kundendaten.");

  const { supabase, organizationId, user, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) throw new Error("Keine Berechtigung.");

  const { error } = await supabase.from("customers").insert({
    organization_id: organizationId,
    created_by: user.id,
    ...parsed.data,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/customers");
}

async function updateCustomer(customerId: string, formData: FormData) {
  "use server";

  const parsedId = z.string().uuid().safeParse(customerId);
  const parsed = customerSchema.safeParse({
    name: formData.get("name"),
    contact_name: formData.get("contact_name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    customer_number: formData.get("customer_number"),
    notes: formData.get("notes"),
  });
  if (!parsedId.success || !parsed.success) {
    throw new Error("Ungültige Kundendaten.");
  }

  const { supabase, organizationId, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) throw new Error("Keine Berechtigung.");

  const { data, error } = await supabase
    .from("customers")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("Could not update customer", { code: error?.code });
    throw new Error("Der Kunde konnte nicht aktualisiert werden.");
  }
  revalidatePath("/customers");
  revalidatePath("/properties");
  revalidatePath("/orders");
}

async function setCustomerArchived(customerId: string, archived: boolean) {
  "use server";

  const parsedId = z.string().uuid().safeParse(customerId);
  if (!parsedId.success || typeof archived !== "boolean") {
    throw new Error("Ungültige Kundenangabe.");
  }

  const { supabase, organizationId, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) throw new Error("Keine Berechtigung.");

  const { data, error } = await supabase
    .from("customers")
    .update({ is_archived: archived })
    .eq("id", parsedId.data)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    console.error("Could not change customer archive state", { code: error?.code });
    throw new Error("Der Kundenstatus konnte nicht geändert werden.");
  }

  revalidatePath("/customers");
  revalidatePath("/properties");
  revalidatePath("/orders");
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    name?: string;
    search?: string;
    status?: string;
  }>;
}) {
  const { supabase, organizationId, role } = await requireOrganization();
  const query = await searchParams;
  const search = (query.search ?? "").trim().slice(0, 100).toLocaleLowerCase("de-DE");
  const status = ["active", "archived", "all"].includes(query.status ?? "")
    ? query.status
    : "active";
  const suggestedEmail = z.string().email().safeParse(query.email ?? "");
  const suggestedName = z
    .string()
    .trim()
    .min(1)
    .max(200)
    .safeParse(query.name ?? "");
  const { data: customers, error } = await supabase
    .from("customers")
    .select("id,name,customer_number,contact_name,email,phone,address,notes,is_archived,created_at")
    .eq("organization_id", organizationId)
    .order("name");

  if (error) {
    console.error("Could not load customers", { code: error.code });
    throw new Error("Die Kundenliste konnte nicht geladen werden.");
  }

  const visibleCustomers = (customers ?? []).filter((customer) => {
    const matchesStatus =
      status === "all" ||
      (status === "archived" ? customer.is_archived : !customer.is_archived);
    const matchesSearch = [
      customer.name,
      customer.customer_number,
      customer.contact_name,
      customer.email,
      customer.phone,
      customer.address,
    ]
      .filter((value): value is string => Boolean(value))
      .some((value) => value.toLocaleLowerCase("de-DE").includes(search));
    return matchesStatus && matchesSearch;
  });
  const isManager = ["owner", "admin"].includes(role);

  return (
    <div className="p-5 md:p-8">
      <div className="mb-7">
        <p className="text-sm text-slate-500">Stammdaten</p>
        <h1 className="mt-1 text-2xl font-semibold">Kunden</h1>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <form method="get" className="flex flex-wrap gap-2 border-b border-slate-100 p-4">
            <label className="sr-only" htmlFor="customer-search">Kunden suchen</label>
            <input
              id="customer-search"
              name="search"
              type="search"
              maxLength={100}
              defaultValue={query.search ?? ""}
              placeholder="Name, Nummer oder Kontaktdaten"
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <label className="sr-only" htmlFor="customer-status">Kundenstatus filtern</label>
            <select
              id="customer-status"
              name="status"
              defaultValue={status}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="active">Aktive</option>
              <option value="archived">Archivierte</option>
              <option value="all">Alle</option>
            </select>
            {suggestedEmail.success && (
              <input type="hidden" name="email" value={suggestedEmail.data} />
            )}
            {suggestedName.success && (
              <input type="hidden" name="name" value={suggestedName.data} />
            )}
            <Button type="submit" variant="secondary">Suchen</Button>
          </form>
          {isManager ? (
            <details open={suggestedEmail.success || suggestedName.success} className="border-b border-slate-100 px-4 py-3">
              <summary className="cursor-pointer text-sm font-medium text-slate-700">Neuen Kunden anlegen</summary>
              <form action={createCustomer} className="mt-4 grid max-w-3xl gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium">
                  Kundenname *
                  <input
                    name="name"
                    required
                    defaultValue={suggestedName.success ? suggestedName.data : ""}
                    className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                  />
                </label>
                <label className="block text-sm font-medium">
                  Kundennummer
                  <input name="customer_number" className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3" />
                </label>
                <label className="block text-sm font-medium">
                  Ansprechpartner
                  <input name="contact_name" className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3" />
                </label>
                <label className="block text-sm font-medium">
                  E-Mail
                  <input
                    name="email"
                    type="email"
                    defaultValue={suggestedEmail.success ? suggestedEmail.data : ""}
                    className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                  />
                </label>
                <label className="block text-sm font-medium">
                  Telefon
                  <input name="phone" className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3" />
                </label>
                <label className="block text-sm font-medium">
                  Anschrift
                  <input name="address" className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3" />
                </label>
                <label className="block text-sm font-medium sm:col-span-2">
                  Notizen
                  <textarea name="notes" rows={3} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2" />
                </label>
                <div className="sm:col-span-2">
                  <Button type="submit">Kunde speichern</Button>
                </div>
              </form>
            </details>
          ) : (
            <p className="border-b border-slate-100 px-4 py-3 text-sm text-slate-500">
              Kunden können nur von Ownern und Admins angelegt oder bearbeitet werden.
            </p>
          )}
          {!visibleCustomers.length ? (
            <div className="px-5 py-12 text-center">
              <p className="font-medium">
                {search ? "Keine passenden Kunden" : "Noch keine Kunden"}
              </p>
              {!search && isManager && (
                <p className="mt-1 text-sm text-slate-500">
                  Über „Neuen Kunden anlegen“ kannst du den ersten Kunden hinzufügen.
                </p>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {visibleCustomers.map((customer) => (
                <article key={customer.id} id={`customer-${customer.id}`} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/customers/${customer.id}`} className="font-medium text-slate-900 hover:underline">
                      {customer.name}
                    </Link>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                      {customer.is_archived ? "Archiviert" : "Aktiv"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {[customer.customer_number, customer.contact_name, customer.email, customer.phone]
                      .filter(Boolean)
                      .join(" · ") || "Keine Kontaktdaten"}
                  </p>
                  {customer.address && (
                    <p className="mt-1 text-sm text-slate-500">{customer.address}</p>
                  )}
                  <Link href={`/customers/${customer.id}`} className="mt-2 inline-block text-sm font-medium text-slate-700 underline">
                    Kundenakte öffnen
                  </Link>
                  {isManager && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                    <details>
                      <summary className="cursor-pointer text-sm font-medium text-slate-700">
                        Kundendaten bearbeiten
                      </summary>
                      <form action={updateCustomer.bind(null, customer.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                        <label className="text-sm font-medium">
                          Kundenname *
                          <input name="name" required defaultValue={customer.name} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                        </label>
                        <label className="text-sm font-medium">
                          Kundennummer
                          <input name="customer_number" defaultValue={customer.customer_number ?? ""} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                        </label>
                        <label className="text-sm font-medium">
                          Ansprechpartner
                          <input name="contact_name" defaultValue={customer.contact_name ?? ""} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                        </label>
                        <label className="text-sm font-medium">
                          E-Mail
                          <input name="email" type="email" defaultValue={customer.email ?? ""} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                        </label>
                        <label className="text-sm font-medium">
                          Telefon
                          <input name="phone" defaultValue={customer.phone ?? ""} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                        </label>
                        <label className="text-sm font-medium">
                          Anschrift
                          <input name="address" defaultValue={customer.address ?? ""} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3" />
                        </label>
                        <label className="text-sm font-medium sm:col-span-2">
                          Notizen
                          <textarea name="notes" rows={3} defaultValue={customer.notes ?? ""} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                        </label>
                        <div className="sm:col-span-2">
                          <Button type="submit" variant="secondary">Änderungen speichern</Button>
                        </div>
                      </form>
                    </details>
                    <form action={setCustomerArchived.bind(null, customer.id, !customer.is_archived)}>
                      <Button type="submit" variant="secondary">
                        {customer.is_archived ? "Reaktivieren" : "Archivieren"}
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
