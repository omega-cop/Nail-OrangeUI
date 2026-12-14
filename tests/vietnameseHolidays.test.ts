import assert from 'node:assert/strict';
import test from 'node:test';
import { vietnameseCalendarDay } from '../utils/vietnameseHolidays.ts';

test('matches all fixed holidays and their categories', () => {
  const cases = [
    [1, 1, 'newYear', true], [14, 2, 'valentine', false], [8, 3, 'women', false],
    [30, 4, 'reunification', true], [1, 5, 'labor', true], [1, 6, 'children', false],
    [2, 9, 'national', true], [20, 10, 'vietnameseWomen', false], [31, 10, 'halloween', false],
    [20, 11, 'teachers', false], [24, 12, 'christmasEve', false], [25, 12, 'christmas', false],
    [31, 12, 'newYearEve', false],
  ] as const;
  for (const [day, month, id, official] of cases) {
    assert.equal(vietnameseCalendarDay(day, month, 2026).holidays.find(event => event.id === id)?.official, official);
  }
  assert.deepEqual(vietnameseCalendarDay(15, 7, 2026).holidays, []);
});

test('resolves Vietnamese lunar holidays across years and retains overlapping events', () => {
  for (const [year, month, first] of [[2021, 2, 12], [2024, 2, 10], [2025, 1, 29], [2026, 2, 17]]) {
    for (let offset = 0; offset < 5; offset++) {
      const date = new Date(Date.UTC(year, month - 1, first + offset));
      const { holidays } = vietnameseCalendarDay(date.getUTCDate(), date.getUTCMonth() + 1, year);
      assert.equal(holidays.find(event => event.id === 'tet')?.name, `Tết Nguyên đán · Mùng ${offset + 1}`);
    }
  }
  assert.deepEqual(vietnameseCalendarDay(14, 2, 2021).holidays.map(event => event.id), ['valentine', 'tet']);
  assert.equal(vietnameseCalendarDay(7, 4, 2025).holidays[0]?.id, 'hungKings');
  assert.equal(vietnameseCalendarDay(6, 10, 2025).holidays[0]?.id, 'midAutumn');
  assert.equal(vietnameseCalendarDay(17, 9, 2024).holidays[0]?.id, 'midAutumn');
  assert.equal(vietnameseCalendarDay(30, 4, 2031).lunar.isLeap, true);
  assert.deepEqual(vietnameseCalendarDay(30, 4, 2031).holidays.map(event => event.id), ['reunification']);
});
