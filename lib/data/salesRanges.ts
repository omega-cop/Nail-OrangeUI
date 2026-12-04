import { businessDate } from './businessDates.ts';
import { businessRevenueWindows } from './revenue.ts';
import type { SalesScope } from './firestoreRepositoryV2.ts';

export const salesScopeKey = ({ group, dates }: SalesScope) => JSON.stringify([group, dates?.from, dates?.through]);

export function calendarDay(day: string, by: number) {
  const value = new Date(day + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + by);
  return value.toISOString().slice(0, 10);
}

export function monthRange(month: string) {
  const from = month + '-01';
  const end = new Date(from + 'T12:00:00Z');
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { from, through: end.toISOString().slice(0, 10) };
}

export function dashboardRange(today: string) {
  const { weekStart, weekEnd, month } = businessRevenueWindows(today);
  const dates = monthRange(month);
  return {
    from: [dates.from, weekStart, calendarDay(today, -6)].sort()[0],
    through: [dates.through, calendarDay(weekEnd, -1)].sort().at(-1)!,
  };
}

export const todayInShop = () => businessDate(new Date().toISOString());
export const reminderRange = (today: string) => ({ from: calendarDay(today, -1), through: today });
