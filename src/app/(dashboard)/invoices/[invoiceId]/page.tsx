import { revalidatePath } from "next/cache";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { PrintInvoiceButton } from "@/components/invoices/print-invoice-button";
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

const paymentSchema = z.object({
  amount: z
    .string()
    .regex(/^\d+(?:\.\d{1,2})?$/)
    .transform(Number)
    .pipe(z.number().positive().max(9_999_999_999.99)),
  paid_at: z.string().refine((value) => value === "" || isCalendarDate(value)),
  note: z.string().trim().max(1000),
});

async function recordPayment(invoiceId: string, formData: FormData) {
  "use server";

  const parsedInvoiceId = z.string().uuid().safeParse(invoiceId);
  const parsedPayment = paymentSchema.safeParse({
    amount: formData.get("amount"),
    paid_at: formData.get("paid_at"),
    note: formData.get("note"),
  });
  if (!parsedInvoiceId.success || !parsedPayment.success) {
    redirect(`/invoices/${encodeURIComponent(invoiceId)}?error=${encodeURIComponent("Bitte prüfe die Zahlungsdaten.")}`);
  }

  const { supabase, organizationId, role } = await requireOrganization();
  if (!["owner", "admin"].includes(role)) {
    throw new Error("Nur Owner und Admin dürfen Zahlungen erfassen.");
  }

  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select("order_id")
    .eq("id", parsedInvoiceId.data)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (invoiceError || !invoice) {
    console.error("Could not load invoice for payment", { code: invoiceError?.code });
    throw new Error("Die Rechnung für die Zahlung konnte nicht geladen werden.");
  }

  const { error } = await supabase.rpc("record_invoice_payment", {
    p_invoice_id: parsedInvoiceId.data,
    p_amount: parsedPayment.data.amount,
    p_paid_at: parsedPayment.data.paid_at || null,
    p_note: parsedPayment.data.note || null,
  });
  if (error) {
    console.error("Could not record invoice payment", { code: error.code });
    const message =
      error.code === "PGRST202"
        ? "Die Zahlungserfassung ist noch nicht eingerichtet. Führe Migration 010_invoice_payments.sql aus."
        : error.code === "P0001"
          ? error.message
          : "Die Zahlung konnte nicht erfasst werden.";
    redirect(`/invoices/${parsedInvoiceId.data}?error=${encodeURIComponent(message)}`);
  }

  revalidatePath(`/invoices/${parsedInvoiceId.data}`);
  revalidatePath("/invoices");
  revalidatePath("/dashboard");
  if (invoice.order_id) revalidatePath(`/orders/${invoice.order_id}`);
}

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ invoiceId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ invoiceId }, { error: queryError }] = await Promise.all([params, searchParams]);
  const { supabase, organizationId, role } = await requireOrganization();
  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select(
      "id,organization_id,order_id,customer_id,invoice_number,invoice_date,due_date,net_amount,tax_amount,gross_amount,paid_amount,currency,status,notes",
    )
    .eq("id", invoiceId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (invoiceError) {
    console.error("Failed to load invoice", { code: invoiceError.code });
    throw new Error("Die Rechnung konnte nicht geladen werden.");
  }
  if (!invoice) notFound();

  const [organizationResult, customerResult, orderResult, itemsResult, paymentsResult] =
    await Promise.all([
      supabase
        .from("organizations")
        .select("name,email,phone,address")
        .eq("id", organizationId)
        .maybeSingle(),
      invoice.customer_id
        ? supabase
            .from("customers")
            .select("name,email,phone,address,postal_code,city,country")
            .eq("id", invoice.customer_id)
            .eq("organization_id", organizationId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      invoice.order_id
        ? supabase
            .from("orders")
            .select("order_number,title")
            .eq("id", invoice.order_id)
            .eq("organization_id", organizationId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase
        .from("invoice_items")
        .select(
          "id,position,description,quantity,unit,unit_net_amount,tax_rate,net_amount,tax_amount,gross_amount",
        )
        .eq("invoice_id", invoice.id)
        .eq("organization_id", organizationId)
        .order("position"),
      supabase
        .from("invoice_payments")
        .select("id,amount,paid_at,note,created_at")
        .eq("invoice_id", invoice.id)
        .eq("organization_id", organizationId)
        .order("paid_at", { ascending: false }),
    ]);

  if (
    organizationResult.error ||
    customerResult.error ||
    orderResult.error ||
    itemsResult.error ||
    paymentsResult.error
  ) {
    console.error("Failed to load invoice details", {
      code:
        organizationResult.error?.code ??
        customerResult.error?.code ??
        orderResult.error?.code ??
        itemsResult.error?.code ??
        paymentsResult.error?.code,
    });
    throw new Error("Rechnungsdetails konnten nicht vollständig geladen werden.");
  }

  const organization = organizationResult.data;
  const customer = customerResult.data;
  const order = orderResult.data;
  const outstandingAmount = Math.max(
    0,
    Number(invoice.gross_amount) - Number(invoice.paid_amount),
  );
  const effectiveStatus = getEffectiveInvoiceStatus({
    status: invoice.status,
    dueDate: invoice.due_date,
    paidAmount: Number(invoice.paid_amount),
    grossAmount: Number(invoice.gross_amount),
  });
  const canRecordPayment =
    ["owner", "admin"].includes(role) &&
    !["paid", "cancelled"].includes(effectiveStatus) &&
    outstandingAmount > 0;

  return (
    <div className="p-5 md:p-8">
      {queryError && (
        <p role="alert" className="mb-4 max-w-3xl rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {queryError}
        </p>
      )}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/invoices" className="text-sm text-slate-600 underline">
          Zurück zu Rechnungen
        </Link>
        <PrintInvoiceButton />
      </div>
      <p className="mb-4 max-w-3xl rounded-lg bg-amber-50 p-3 text-sm text-amber-900 print:hidden">
        Prüfe vor dem Versand insbesondere Steuersatz, Unternehmensangaben und
        gesetzliche Pflichtangaben. Diese lokale Druckansicht ersetzt keine
        steuerliche Prüfung.
      </p>

      <article
        id="printable-invoice"
        className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm md:p-10"
      >
        <div className="flex flex-wrap justify-between gap-8">
          <div className="max-w-sm">
            <h1 className="text-2xl font-bold">{organization?.name ?? "Unternehmen"}</h1>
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
          <div className="min-w-52 text-sm">
            <p className="text-xs uppercase tracking-wide text-slate-500">Rechnung</p>
            <p className="mt-1 text-xl font-semibold">{invoice.invoice_number}</p>
            <dl className="mt-4 space-y-2">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Rechnungsdatum</dt>
                <dd>{formatDate(invoice.invoice_date)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Fällig am</dt>
                <dd>{formatDate(invoice.due_date)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Status</dt>
                <dd>{invoiceStatusLabels[effectiveStatus] ?? effectiveStatus}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="mt-12 grid gap-8 sm:grid-cols-2">
          <section>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Rechnung an
            </h2>
            <p className="mt-2 font-semibold">{customer?.name ?? "Kunde nicht hinterlegt"}</p>
            {customer?.address && <p className="mt-1 text-sm">{customer.address}</p>}
            {[customer?.postal_code, customer?.city].filter(Boolean).length > 0 && (
              <p className="text-sm">
                {[customer?.postal_code, customer?.city].filter(Boolean).join(" ")}
              </p>
            )}
            {customer?.country && customer.country !== "Deutschland" && (
              <p className="text-sm">{customer.country}</p>
            )}
            {customer?.email && <p className="mt-1 text-sm">{customer.email}</p>}
            {customer?.phone && <p className="text-sm">{customer.phone}</p>}
          </section>
          <section className="sm:text-right">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Auftrag
            </h2>
            <p className="mt-2 font-semibold">{order?.order_number ?? "—"}</p>
            <p className="mt-1 text-sm text-slate-600">{order?.title ?? ""}</p>
          </section>
        </div>

        <div className="mt-10 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-left">
                <th className="py-3 pr-3">Leistung</th>
                <th className="px-3 py-3 text-right">Menge</th>
                <th className="px-3 py-3 text-right">Netto / Einheit</th>
                <th className="px-3 py-3 text-right">USt.</th>
                <th className="py-3 pl-3 text-right">Netto</th>
              </tr>
            </thead>
            <tbody>
              {itemsResult.data.map((item) => (
                <tr key={item.id} className="border-b border-slate-100 align-top">
                  <td className="py-3 pr-3">{item.description}</td>
                  <td className="px-3 py-3 text-right">
                    {Number(item.quantity)} {item.unit}
                  </td>
                  <td className="px-3 py-3 text-right">
                    {formatCurrency(Number(item.unit_net_amount), invoice.currency)}
                  </td>
                  <td className="px-3 py-3 text-right">{Number(item.tax_rate)} %</td>
                  <td className="py-3 pl-3 text-right">
                    {formatCurrency(Number(item.net_amount), invoice.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="ml-auto mt-6 w-full max-w-sm space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt>Zwischensumme netto</dt>
            <dd>{formatCurrency(Number(invoice.net_amount), invoice.currency)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Umsatzsteuer</dt>
            <dd>{formatCurrency(Number(invoice.tax_amount), invoice.currency)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-slate-300 pt-3 text-base font-semibold">
            <dt>Gesamtbetrag</dt>
            <dd>{formatCurrency(Number(invoice.gross_amount), invoice.currency)}</dd>
          </div>
        </dl>

        {invoice.notes && (
          <section className="mt-10 border-t border-slate-200 pt-5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Hinweis
            </h2>
            <p className="mt-2 whitespace-pre-wrap text-sm">{invoice.notes}</p>
          </section>
        )}
      </article>

      <section className="mx-auto mt-6 grid max-w-4xl gap-6 print:hidden xl:grid-cols-[1fr_360px]">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold">Zahlungsverlauf</h2>
          {!paymentsResult.data.length ? (
            <p className="mt-3 text-sm text-slate-500">Bisher wurden keine Zahlungen erfasst.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {paymentsResult.data.map((payment) => (
                <li key={payment.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-medium">{formatDate(payment.paid_at)}</p>
                    {payment.note && (
                      <p className="mt-1 whitespace-pre-wrap text-slate-500">{payment.note}</p>
                    )}
                  </div>
                  <p className="font-medium">
                    {formatCurrency(Number(payment.amount), invoice.currency)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {canRecordPayment && (
          <div className="h-fit rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold">Zahlung erfassen</h2>
            <p className="mt-2 text-sm text-slate-600">
              Offener Betrag:{" "}
              <span className="font-semibold">
                {formatCurrency(outstandingAmount, invoice.currency)}
              </span>
            </p>
            <form action={recordPayment.bind(null, invoice.id)} className="mt-4 space-y-4">
              <label className="block text-sm font-medium">
                Eingegangener Betrag *
                <input
                  name="amount"
                  type="number"
                  min="0.01"
                  max={outstandingAmount.toFixed(2)}
                  step="0.01"
                  defaultValue={outstandingAmount.toFixed(2)}
                  required
                  className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                />
              </label>
              <label className="block text-sm font-medium">
                Eingangsdatum
                <input
                  name="paid_at"
                  type="date"
                  className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3"
                />
                <span className="mt-1 block text-xs font-normal text-slate-500">
                  Leer = heute
                </span>
              </label>
              <label className="block text-sm font-medium">
                Hinweis
                <textarea
                  name="note"
                  maxLength={1000}
                  rows={2}
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <p className="text-xs leading-5 text-slate-500">
                Die Erfassung dokumentiert eine bereits eingegangene Zahlung. Es wird keine
                Zahlung ausgelöst.
              </p>
              <button
                type="submit"
                className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-700"
              >
                Zahlung speichern
              </button>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}
