import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countNewCustomers } from '../lib/data/customerAcquisition.ts';

const month = '2026-12';
const before = '2026-11-30T16:59:59.999Z';
const first = '2026-11-30T17:00:00.000Z';
const last = '2026-12-31T16:59:59.999Z';
const next = '2026-12-31T17:00:00.000Z';

test('counts unique confirmed cloud profiles in the Vietnam business month', () => {
  for (const count of [0, 1, 10, 100]) {
    const newRows = Array.from({ length: count }, (_, index) => ({ id: String(index), name: 'Khách thử', createdAt: first }));
    const rows = [
      ...newRows, ...newRows,
      { id: 'old', name: 'Vừa sửa hồ sơ', createdAt: before, updatedAt: first, lastVisitDate: first },
      { id: 'next', name: 'Tháng sau', createdAt: next },
      { id: 'unknown', name: 'Khách cũ không rõ ngày tạo' },
    ];
    assert.equal(countNewCustomers(rows, month, true), count);
  }
  assert.equal(countNewCustomers([{ id: 'last', name: 'Cuối tháng', createdAt: last }], month, true), 1);
});

test('local profile IDs preserve the creation month across edits and skip unknown legacy IDs', () => {
  const idAt = (instant: string) => `cust-${Date.parse(instant)}abc123def`;
  const rows = [before, first, last, next].map(instant => ({ id: idAt(instant), name: 'Tên đã sửa' }));
  rows.push({ id: 'legacy-1', name: 'Hồ sơ cũ' });
  assert.equal(countNewCustomers(rows, month, false), 2);
  assert.equal(countNewCustomers(rows, month, true), 0);
});
