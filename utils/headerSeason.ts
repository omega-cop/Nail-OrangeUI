import { businessDate, businessDateBounds } from '../lib/data/businessDates.ts';
import { vietnameseLunarDate } from './vietnameseLunarDate.ts';

export type HeaderSeason = 'christmas' | 'new-year' | 'lunar-new-year';

export function headerSeason(dayKey: string): HeaderSeason | null {
  const [year, month, day] = dayKey.split('-').map(Number);
  const lunar = vietnameseLunarDate(day, month, year);
  if (!lunar.isLeap && (lunar.month === 12 || (lunar.month === 1 && lunar.day <= 10))) {
    return 'lunar-new-year';
  }
  if ((month === 12 && day >= 29) || (month === 1 && day <= 2)) return 'new-year';
  return month === 12 && day <= 28 ? 'christmas' : null;
}

export function vietnamHeaderClock(now: Date) {
  const dayKey = businessDate(now.toISOString());
  return {
    season: headerSeason(dayKey),
    nextMidnight: businessDateBounds({ from: dayKey, through: dayKey }).end,
  };
}
