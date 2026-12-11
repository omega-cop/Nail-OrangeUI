import assert from 'node:assert/strict';
import test from 'node:test';
import { headerSeason, vietnamHeaderClock } from '../utils/headerSeason.ts';

test('season boundaries are inclusive and New Year spans the Gregorian year', () => {
  assert.equal(headerSeason('2026-11-30'), null);
  assert.equal(headerSeason('2026-12-01'), 'christmas');
  assert.equal(headerSeason('2026-12-28'), 'christmas');
  assert.equal(headerSeason('2026-12-29'), 'new-year');
  assert.equal(headerSeason('2026-12-31'), 'new-year');
  assert.equal(headerSeason('2027-01-01'), 'new-year');
  assert.equal(headerSeason('2027-01-02'), 'new-year');
  assert.equal(headerSeason('2027-01-03'), null);
});

test('Vietnamese lunar dates take priority and the tenth day ends the season', () => {
  assert.equal(headerSeason('2024-01-10'), null);
  assert.equal(headerSeason('2024-01-11'), 'lunar-new-year');
  assert.equal(headerSeason('2024-02-19'), 'lunar-new-year');
  assert.equal(headerSeason('2024-02-20'), null);
  assert.equal(headerSeason('2025-02-07'), 'lunar-new-year');
  assert.equal(headerSeason('2025-02-08'), null);
  assert.equal(headerSeason('2026-02-26'), 'lunar-new-year');
  assert.equal(headerSeason('2026-02-27'), null);
  assert.equal(headerSeason('2024-12-30'), 'new-year');
  assert.equal(headerSeason('2024-12-31'), 'lunar-new-year');
  assert.equal(headerSeason('2025-01-01'), 'lunar-new-year');
  assert.equal(headerSeason('2022-12-24'), 'lunar-new-year');
  assert.equal(headerSeason('2025-08-01'), null); // Leap sixth month.
});

test('clock switches seasons at midnight in Ho Chi Minh City', () => {
  const before = vietnamHeaderClock(new Date('2026-12-28T16:59:59.999Z'));
  assert.equal(before.season, 'christmas');
  assert.equal(before.nextMidnight.toISOString(), '2026-12-28T17:00:00.000Z');
  const after = vietnamHeaderClock(before.nextMidnight);
  assert.equal(after.season, 'new-year');
  assert.equal(after.nextMidnight.toISOString(), '2026-12-29T17:00:00.000Z');
});
