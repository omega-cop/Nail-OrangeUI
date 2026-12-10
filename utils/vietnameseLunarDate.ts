import { LichTa } from '@lichta/core';

export function vietnameseLunarDate(day: number, month: number, year: number) {
  const lunar = LichTa.toLunar(day, month, year, 7);
  return {
    day: lunar.day,
    month: lunar.month,
    year: lunar.year,
    isLeap: lunar.isLeap,
    label: lunar.day === 1 ? `1/${lunar.month}` : String(lunar.day),
  };
}
