export function getCustomerProperties<T extends { customer_id: string }>(
  properties: T[],
  customerId: string,
): T[] {
  return properties.filter((property) => property.customer_id === customerId);
}
