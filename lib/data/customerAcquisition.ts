import type { Customer } from '../../types.ts';
import { businessDate } from './businessDates.ts';

export type CustomerProfile = Customer & { createdAt?: string };

export function countNewCustomers(customers: readonly CustomerProfile[], month: string, cloud: boolean) {
  const ids = new Set<string>();
  for (const customer of customers) {
    // The local creation path embeds Date.now() in the ID and edits retain the same ID.
    const localMillis = /^cust-(\d{13})[a-z0-9]{1,9}$/.exec(customer.id)?.[1];
    const createdAt = cloud ? customer.createdAt : localMillis ? new Date(Number(localMillis)).toISOString() : undefined;
    if (createdAt && businessDate(createdAt).slice(0, 7) === month) ids.add(customer.id);
  }
  return ids.size;
}
