import type { Bill, Customer } from '../../types.ts';
import { businessDate } from './businessDates.ts';

export type RevenueHeader = Pick<Bill, 'customerId' | 'customerName' | 'date' | 'total'>;

export function revenueByBusinessDay(bills: readonly RevenueHeader[]) {
  const days = new Map<string, number>();
  for (const bill of bills) {
    const day = businessDate(bill.date);
    days.set(day, (days.get(day) ?? 0) + bill.total);
  }
  return days;
}

export function businessRevenueWindows(today: string) {
  const date = new Date(today + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  const weekStart = date.toISOString().slice(0, 10);
  date.setUTCDate(date.getUTCDate() + 7);
  return { weekStart, weekEnd: date.toISOString().slice(0, 10), month: today.slice(0, 7) };
}

export function customerRevenueKey(bill: Pick<Bill, 'customerId' | 'customerName'>, byId: boolean) {
  const name = bill.customerName.trim().toLowerCase();
  return byId ? (bill.customerId ? 'id:' + bill.customerId : 'name:' + name) : name;
}

export function profileRevenueKey(customer: Customer, byId: boolean) {
  return byId ? 'id:' + customer.id : customer.name.trim().toLowerCase();
}
