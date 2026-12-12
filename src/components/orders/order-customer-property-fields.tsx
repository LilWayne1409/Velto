"use client";

import { useState } from "react";
import { getCustomerProperties } from "@/modules/orders/customer-properties";

export function OrderCustomerPropertyFields({
  customers,
  properties,
  initialCustomerId,
}: {
  customers: Array<{ id: string; name: string }>;
  properties: Array<{ id: string; name: string; customer_id: string }>;
  initialCustomerId: string;
}) {
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [propertyId, setPropertyId] = useState("");
  const customerProperties = getCustomerProperties(properties, customerId);

  return (
    <>
      <label className="block text-sm font-medium">
        Kunde *
        <select name="customer_id" required value={customerId} onChange={(event) => {
          setCustomerId(event.target.value);
          setPropertyId("");
        }} className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3">
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>{customer.name}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        Einsatzort
        <select name="property_id" value={propertyId} onChange={(event) => setPropertyId(event.target.value)}
          className="mt-2 h-10 w-full rounded-lg border border-slate-300 px-3">
          <option value="">{customerProperties.length ? "Kein Einsatzort" : "Kein Einsatzort für diesen Kunden"}</option>
          {customerProperties.map((property) => (
            <option key={property.id} value={property.id}>{property.name}</option>
          ))}
        </select>
      </label>
    </>
  );
}
