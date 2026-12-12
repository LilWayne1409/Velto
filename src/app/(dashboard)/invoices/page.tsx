import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { requireOrganization } from "@/lib/auth";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  getEffectiveInvoiceStatus,
  invoiceStatusLabels,
} from "@/lib/invoice-status";

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

const invoiceSchema = z.object({
  order_id: z.string().uuid(),
  invoice_date: z.string().refine((value) => value === "" || isCalendarDate(value)),
  due_date: z.string().refine((value) => value === "" || isCalendarDate(value)),
  description: z.string().trim().min(1).max(2000),
  quantity: z
    .string()
    .regex(/^\d+(?:\.\d{1,3})?$/)
    .transform(Number)
    .pipe(z.number().positive().max(1_000_000)),
  unit: z.string().trim().min(1).max(30),
  unit_net_amount: z
    .string()
    .regex(/^\d+(?:\.\d{1,2})?$/)
    .transform(Number)
    .pipe(z.number().min(0).max(9_999_999_999.99)),
  tax_rate: z
    .string()
    .regex(/^\d+(?:\.\d{1,2})?$/)
    .transform(Number)
    .pipe(z.number().min(0).max(100)),
  notes: z.string().trim().max(5000),
});

async function createInvoice(formData: FormData) {
  "use server";

  const parsed = invoiceSchema.safeParse({
    order_id: formData.get("order_id"),
    invoice_date: formData.get("invoice_date"),
    due_date: formData.get("due_date"),
    description: formData.get("description"),
    quantity: formData.get("quantity"),
    unit: formData.get("unit"),
    unit_net_amount: formData.get("unit_net_amount"),
    tax_rate: formData.get("tax_rate"),
    notes: formData.get("notes"),
  });
  if (!parsed.success) throw new Error("Bitte prüfe die Rechnungsdaten.");

  const { supabase, user, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) {
    throw new Error("Nur Owner und Admin dürfen Rechnungen erstellen.");
  }

  const { data: invoiceId, error } = await supabase.rpc(
    "create_invoice_from_order",
    {
      p_order_id: parsed.data.order_id,
      p_invoice_date: parsed.data.invoice_date || null,
      p_due_date: parsed.data.due_date || null,
      p_description: parsed.data.description,
      p_quantity: parsed.data.quantity,
      p_unit: parsed.data.unit,
      p_unit_net_amount: parsed.data.unit_net_amount,
      p_tax_rate: parsed.data.tax_rate,
      p_notes: parsed.data.notes || null,
    },
  );

  if (error) {
    console.error("Could not create invoice", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
      userId: user.id,
    });
    const message =
      error.code === "P0001"
        ? error.message
        : error.code === "PGRST202" || error.code === "42883"
          ? "Die Rechnungsfunktion fehlt. Führe 007_invoice_workflow.sql aus. Falls die Migration bereits ausgeführt wurde, lade den Supabase-Schema-Cache mit NOTIFY pgrst, 'reload schema'; neu."
          : error.code === "42501"
            ? "Supabase hat die Rechnungserstellung verweigert. Prüfe deine Owner-/Admin-Rolle und die Berechtigungen aus Migration 007."
            : `Rechnung konnte nicht erstellt werden (Datenbankfehler ${error.code || "unbekannt"}). Prüfe die Server-Logs.`;
    redirect(`/invoices?error=${encodeURIComponent(message)}`);
  }

  if (!invoiceId) {
    console.error("Invoice creation returned no id", { userId: user.id });
    redirect(
      `/invoices?error=${encodeURIComponent("Die Rechnung wurde nicht bestätigt. Bitte prüfe die Server-Logs.")}`,
    );
  }

  revalidatePath("/invoices");
  revalidatePath("/orders");
  revalidatePath(`/orders/${parsed.data.order_id}`);
  redirect(`/invoices/${invoiceId}`);
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; search?: string; status?: string }>;
}) {
  const { supabase, organizationId, role } = await requireOrganization();
  const query = await searchParams;
  const { error: queryError } = query;
  const search = (query.search ?? "").trim().slice(0, 100).toLocaleLowerCase("de-DE");
  const parsedStatus = z
    .enum(["all", "open", "partially_paid", "paid", "overdue", "cancelled"])
    .safeParse(query.status ?? "all");
  const status = parsedStatus.success ? parsedStatus.data : "all";
  const [invoicesResult, ordersResult] = await Promise.all([
    supabase
      .from("invoices")
      .select("id,invoice_number,invoice_date,due_date,gross_amount,paid_amount,currency,status")
      .eq("organization_id", organizationId)
      .order("invoice_date", { ascending: false }),
    ["owner", "admin"].includes(role)
      ? supabase
          .from("orders")
          .select("id,order_number,title,customer_id,currency,customer:customers!orders_organization_customer_fkey(name)")
          .eq("organization_id", organizationId)
          .eq("status", "completed")
          .eq("invoice_status", "not_created")
          .eq("is_archived", false)
          .not("customer_id", "is", null)
          .order("completed_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (invoicesResult.error || ordersResult.error) {
    console.error("Failed to load invoices", {
      code: invoicesResult.error?.code ?? ordersResult.error?.code,
    });
    throw new Error("Rechnungen oder erledigte Aufträge konnten nicht geladen werden.");
  }

  const filteredInvoices = invoicesResult.data.filter((invoice) => {
    const effectiveStatus = getEffectiveInvoiceStatus({
      status: invoice.status,
      dueDate: invoice.due_date,
      paidAmount: Number(invoice.paid_amount),
      grossAmount: Number(invoice.gross_amount),
    });
    return (
      (status === "all" || status === effectiveStatus) &&
      invoice.invoice_number.toLocaleLowerCase("de-DE").includes(search)
    );
  });

  return (
    <div className="p-5 md:p-8">
      <h1 className="text-2xl font-semibold">Rechnungen</h1>
      {queryError && (
        <p role="alert" className="mt-4 max-w-3xl rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {queryError}
        </p>
      )}

      <div className="mt-7 grid gap-6 xl:grid-cols-[1fr_380px]">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <form method="get" className="flex flex-wrap gap-2 border-b border-slate-100 p-4">
            <label className="sr-only" htmlFor="invoice-search">Rechnungen suchen</label>
            <input
              id="invoice-search"
              name="search"
              type="search"
              maxLength={100}
              defaultValue={query.search ?? ""}
              placeholder="Rechnungsnummer"
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <label className="sr-only" htmlFor="invoice-status">Rechnungsstatus filtern</label>
            <select
              id="invoice-status"
              name="status"
              defaultValue={status}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="all">Alle Status</option>
              {Object.entries(invoiceStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <Button type="submit" variant="secondary">Filtern</Button>
          </form>
          {!filteredInvoices.length ? (
            <div className="px-5 py-12 text-center">
              <p className="font-medium">
                {search || status !== "all" ? "Keine passenden Rechnungen" : "Noch keine Rechnungen"}
              </p>
              {!search && status === "all" && (
                <p className="mt-1 text-sm text-slate-500">
                  Erstelle eine Rechnung aus einem erledigten Auftrag.
                </p>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredInvoices.map((invoice) => {
                const status = getEffectiveInvoiceStatus({
                  status: invoice.status,
                  dueDate: invoice.due_date,
                  paidAmount: Number(invoice.paid_amount),
                  grossAmount: Number(invoice.gross_amount),
                });
                return (
                  <Link
                    key={invoice.id}
                    href={`/invoices/${invoice.id}`}
                    className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50"
                  >
                    <div>
                      <p className="font-medium">{invoice.invoice_number}</p>
                      <p className="mt-1 text-sm text-slate-500">
                        {formatDate(invoice.invoice_date)} · Fällig {formatDate(invoice.due_date)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">
                        {formatCurrency(Number(invoice.gross_amount), invoice.currency)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {invoiceStatusLabels[status] ?? status}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {["owner", "admin"].includes(role) && (
          <section className="h-fit rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-2 font-semibold">Rechnung aus Auftrag erstellen</h2>
            <p className="mb-5 text-sm text-slate-500">
              Nur erledigte, noch nicht abgerechnete Aufträge stehen zur Auswahl.
              Preise werden als Nettobetrag erfasst.
            </p>
            {!ordersResult.data?.length ? (
              <p className="text-sm text-slate-500">
                Es gibt aktuell keine erledigten Aufträge mit aktivem Kunden, die noch
                abgerechnet werden können.
              </p>
            ) : (
              <form action={createInvoice} className="space-y-4">
                <label className="block text-sm font-medium">
                  Auftrag *
                  <select
                    name="order_id"
                    required
                    defaultValue=""
                    className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3"
                  >
                    <option value="" disabled>Auftrag auswählen</option>
                    {ordersResult.data.map((order) => {
                      const customer = order.customer as unknown as { name: string } | null;
                      return (
                        <option key={order.id} value={order.id}>
                          {order.order_number} · {order.title} · {customer?.name ?? "Kunde"}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Rechnungsdatum
                    <input
                      name="invoice_date"
                      type="date"
                      className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                    />
                    <span className="mt-1 block text-xs font-normal text-slate-500">
                      Leer = heute
                    </span>
                  </label>
                  <label className="block text-sm font-medium">
                    Fällig am
                    <input
                      name="due_date"
                      type="date"
                      className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                    />
                    <span className="mt-1 block text-xs font-normal text-slate-500">
                      Leer = in 14 Tagen
                    </span>
                  </label>
                </div>
                <label className="block text-sm font-medium">
                  Leistungsbeschreibung *
                  <input
                    name="description"
                    required
                    maxLength={2000}
                    placeholder="z. B. Wartungsarbeiten laut Auftrag"
                    className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                  />
                </label>
                <div className="grid grid-cols-3 gap-3">
                  <label className="block text-sm font-medium">
                    Menge *
                    <input
                      name="quantity"
                      type="number"
                      min="0.001"
                      max="1000000"
                      step="0.001"
                      defaultValue="1"
                      required
                      className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Einheit *
                    <input
                      name="unit"
                      maxLength={30}
                      defaultValue="Pauschale"
                      required
                      className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Netto je Einheit *
                    <input
                      name="unit_net_amount"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                    />
                  </label>
                </div>
                <label className="block text-sm font-medium">
                  Umsatzsteuer in % *
                  <input
                    name="tax_rate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    defaultValue="19"
                    required
                    className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                  />
                </label>
                <label className="block text-sm font-medium">
                  Hinweis
                  <textarea
                    name="notes"
                    maxLength={5000}
                    rows={3}
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </label>
                <p className="text-xs leading-5 text-slate-500">
                  Die App erstellt eine lokale Rechnungsansicht zum Prüfen und Drucken.
                  Prüfe Steuersatz und Pflichtangaben vor dem Versand.
                </p>
                <Button type="submit" className="w-full">Rechnung erstellen</Button>
              </form>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
