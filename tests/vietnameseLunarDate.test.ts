import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vietnameseLunarDate } from '../utils/vietnameseLunarDate.ts';

test('labels the first day and subsequent days across the Gregorian year boundary', () => {
  assert.deepEqual(vietnameseLunarDate(31, 12, 2024),
    { day: 1, month: 12, year: 2024, isLeap: false, label: '1/12' });
  assert.deepEqual(vietnameseLunarDate(1, 1, 2025),
    { day: 2, month: 12, year: 2024, isLeap: false, label: '2' });
});

test('distinguishes the regular sixth month, leap sixth month and seventh month in 2025', () => {
  assert.equal(vietnameseLunarDate(24, 7, 2025).isLeap, false);
  assert.deepEqual(vietnameseLunarDate(25, 7, 2025),
    { day: 1, month: 6, year: 2025, isLeap: true, label: '1/6' });
  assert.equal(vietnameseLunarDate(26, 7, 2025).label, '2');
  assert.deepEqual(vietnameseLunarDate(23, 8, 2025),
    { day: 1, month: 7, year: 2025, isLeap: false, label: '1/7' });
});

test('rolls the lunar year over at Vietnamese Tết in UTC+7', () => {
  assert.deepEqual(vietnameseLunarDate(16, 2, 2026),
    { day: 29, month: 12, year: 2025, isLeap: false, label: '29' });
  assert.deepEqual(vietnameseLunarDate(17, 2, 2026),
    { day: 1, month: 1, year: 2026, isLeap: false, label: '1/1' });
  // Việt Nam celebrated Tết one day before China in 2007.
  assert.equal(vietnameseLunarDate(17, 2, 2007).label, '1/1');
});
