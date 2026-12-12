"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getCustomerProperties } from "@/modules/orders/customer-properties";

type Option = { id: string; name: string; is_archived: boolean };
type Property = Option & { customer_id: string };
type Employee = { userId: string; name: string; active: boolean; assigned: boolean };
export type EditableOrder = {
  id: string; updated_at: string; title: string; description: string | null;
  customer_id: string | null; property_id: string | null;
  contact_name: string | null; contact_phone: string | null; contact_email: string | null;
  requested_date: string | null; requested_time: string | null;
  priority: string; agreed_price: number | null; currency: string;
};

export function OrderEditor({
  order, customers, properties, employees, save,
}: {
  order: EditableOrder;
  customers: Option[];
  properties: Property[];
  employees: Employee[];
  save: (orderId: string, expectedUpdatedAt: string, data: FormData) => Promise<{ error?: string }>;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [customerId, setCustomerId] = useState(order.customer_id ?? "");
  const [propertyId, setPropertyId] = useState(order.property_id ?? "");
  const [pending, startTransition] = useTransition();
  const historyGuard = useRef(false);

  useEffect(() => {
    if (!editing || !dirty) return;
    const url = window.location.href;
    const pushGuard = () => {
      window.history.pushState({ ...window.history.state, __orderEditGuard: order.id }, "", url);
      historyGuard.current = true;
    };
    const onPopState = (event: PopStateEvent) => {
      if (!historyGuard.current) return;
      event.stopImmediatePropagation();
      historyGuard.current = false;
      if (window.confirm("Ungespeicherte Änderungen verwerfen?")) {
        setDirty(false);
        setEditing(false);
        window.history.back();
      } else {
        pushGuard();
      }
    };
    pushGuard();
    window.addEventListener("popstate", onPopState, true);
    return () => {
      window.removeEventListener("popstate", onPopState, true);
      if (historyGuard.current && window.location.href === url && window.history.state?.__orderEditGuard === order.id) {
        historyGuard.current = false;
        window.history.back();
      }
    };
  }, [dirty, editing, order.id]);

  useEffect(() => {
    if (!editing) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty) { event.preventDefault(); event.returnValue = ""; }
    };
    const guardLinks = (event: MouseEvent) => {
      if (!dirty || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]") as HTMLAnchorElement | null;
      if (link && link.target !== "_blank") {
        const destination = new URL(link.href, window.location.href);
        if (destination.origin === window.location.origin && destination.pathname === window.location.pathname && destination.search === window.location.search) return;
        if (!window.confirm("Ungespeicherte Änderungen verwerfen?")) {
          event.preventDefault();
          event.stopPropagation();
        } else {
          historyGuard.current = false;
        }
      }
    };
    const guardOtherForms = (event: SubmitEvent) => {
      if (dirty && event.target instanceof HTMLFormElement &&
          event.target.id !== "order-edit-form" &&
          !window.confirm("Ungespeicherte Änderungen verwerfen?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", guardLinks, true);
    document.addEventListener("submit", guardOtherForms, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", guardLinks, true);
      document.removeEventListener("submit", guardOtherForms, true);
    };
  }, [editing, dirty]);

  function cancel() {
    if (dirty && !window.confirm("Ungespeicherte Änderungen verwerfen?")) return;
    setEditing(false);
    setDirty(false);
    setError("");
    setCustomerId(order.customer_id ?? "");
    setPropertyId(order.property_id ?? "");
  }

  const field = "mt-2 min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
  if (!editing) return (
    <div>
      <Button type="button" className="min-h-11" onClick={() => { setEditing(true); setSaved(false); }}>Bearbeiten</Button>
      {saved && <p role="status" className="mt-2 text-sm text-emerald-700">Änderungen gespeichert.</p>}
    </div>
  );
  const customerProperties = getCustomerProperties(properties, customerId)
    .filter((property) => !property.is_archived || property.id === order.property_id);

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Auftrag bearbeiten</h2>
      <p className="mt-1 text-sm text-slate-600">Änderungen werden erst nach dem Speichern übernommen.</p>
      <form id="order-edit-form" className="mt-5 grid gap-4 sm:grid-cols-2" onChange={() => setDirty(true)}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setError("");
          startTransition(async () => {
            try {
              const result = await save(order.id, order.updated_at, data);
              if (result.error) { setError(result.error); return; }
              setDirty(false);
              setEditing(false);
              setSaved(true);
              router.refresh();
            } catch (error) {
              console.error("Order save request failed", { type: error instanceof Error ? error.name : "unknown" });
              setError("Die Speicheranfrage ist fehlgeschlagen. Bitte prüfe deine Verbindung und lade die Seite bei Bedarf neu.");
            }
          });
        }}>
        <label className="block text-sm font-medium sm:col-span-2">Auftragstitel *
          <input name="title" required minLength={3} maxLength={200} defaultValue={order.title} className={field} />
        </label>
        <label className="block text-sm font-medium sm:col-span-2">Auftragsbeschreibung
          <textarea name="description" rows={4} maxLength={10000} defaultValue={order.description ?? ""} className={field} />
        </label>
        <label className="block text-sm font-medium">Kunde
          <select name="customer_id" value={customerId} className={field} onChange={(event) => { setCustomerId(event.target.value); setPropertyId(""); }}>
            <option value="">Kein Kunde zugeordnet</option>
            {customers.filter((customer) => !customer.is_archived || customer.id === order.customer_id).map((customer) =>
              <option key={customer.id} value={customer.id}>{customer.name}{customer.is_archived ? " (archiviert)" : ""}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">Einsatzort
          <select name="property_id" value={propertyId} className={field} onChange={(event) => setPropertyId(event.target.value)}>
            <option value="">{customerId ? "Kein Einsatzort" : "Zuerst Kunde auswählen"}</option>
            {customerProperties.map((property) => <option key={property.id} value={property.id}>{property.name}{property.is_archived ? " (archiviert)" : ""}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">Ansprechpartner
          <input name="contact_name" maxLength={200} defaultValue={order.contact_name ?? ""} className={field} />
        </label>
        <label className="block text-sm font-medium">Telefon Ansprechpartner
          <input name="contact_phone" type="tel" maxLength={100} defaultValue={order.contact_phone ?? ""} className={field} />
        </label>
        <label className="block text-sm font-medium">E-Mail Ansprechpartner
          <input name="contact_email" type="email" maxLength={254} defaultValue={order.contact_email ?? ""} className={field} />
        </label>
        <label className="block text-sm font-medium">Priorität
          <select name="priority" defaultValue={order.priority} className={field}>
            <option value="low">Niedrig</option><option value="normal">Normal</option>
            <option value="high">Hoch</option><option value="urgent">Dringend</option>
          </select>
        </label>
        <label className="block text-sm font-medium">Gewünschter Termin
          <input name="requested_date" type="date" lang="de-DE" defaultValue={order.requested_date ?? ""} className={field} />
        </label>
        <label className="block text-sm font-medium">Gewünschte Uhrzeit
          <input name="requested_time" type="time" lang="de-DE" step="60" defaultValue={order.requested_time?.slice(0, 5) ?? ""} className={field} />
        </label>
        <label className="block text-sm font-medium">Vereinbarter Preis ({order.currency})
          <input name="agreed_price" inputMode="decimal" maxLength={13} defaultValue={order.agreed_price ?? ""} placeholder="z. B. 125,50" className={field} />
        </label>
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium">Zugewiesene Mitarbeitende</legend>
          <p className="mt-1 text-sm text-slate-600">Nur aktive Mitarbeitende können neu zugewiesen werden.</p>
          {employees.filter((employee) => employee.active).length === 0 && <p className="mt-2 text-sm text-slate-500">Es gibt keine aktiven Mitarbeiterkonten.</p>}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {employees.filter((employee) => employee.active || employee.assigned).map((employee) =>
              <label key={employee.userId} className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-200 px-3 text-sm">
                <input type="checkbox" name="employee_ids" value={employee.userId} defaultChecked={employee.assigned} />
                <span>{employee.name}{!employee.active && " (nicht aktiv – bestehende Zuweisung)"}</span>
              </label>)}
          </div>
        </fieldset>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2">{error}</p>}
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <Button type="submit" disabled={pending} className="min-h-11">{pending ? "Speichern …" : "Änderungen speichern"}</Button>
          <Button type="button" variant="secondary" disabled={pending} className="min-h-11" onClick={cancel}>Abbrechen</Button>
        </div>
      </form>
    </section>
  );
}
