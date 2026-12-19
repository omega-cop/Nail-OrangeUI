import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accountStorageKey } from '../lib/accountStorage.ts';
import { convertLocalSale, readLocalSales, writeLocalSales } from '../lib/data/localSales.ts';
import { conversionTicket } from '../lib/data/conversionTicket.ts';
import type { Bill, Booking } from '../types.ts';

const uid = 'conversion-test';
const source: Booking = {
  id: 'source', date: '2026-12-19T10:00:00.000Z', customerName: 'Fixture', customerId: 'fixture',
  items: [{ id: 'line', serviceId: 'service', name: 'Manicure', quantity: 1, price: 150001 }],
  total: 135001, discountType: 'percent', discountValue: 10,
};
const { id: _sourceId, ...fields } = source;
const draft: Bill = { ...fields, id: '', note: 'Edited draft' };

function fixture() {
  const billsKey = accountStorageKey(uid, 'nailSpaBills');
  const bookingsKey = accountStorageKey(uid, 'nailSpaBookings');
  const data = new Map([[billsKey, '[]'], [bookingsKey, JSON.stringify([source])]]);
  let fail: 'before' | 'after' | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  const locks = {
    request<T>(_key: string, callback: () => T) {
      const next = queue.then(callback);
      queue = next.catch(() => {});
      return next;
    },
  } as Pick<LockManager, 'request'>;
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem(key: string, value: string) {
      if (fail === 'before') throw Error('Write rejected');
      data.set(key, value);
      if (fail === 'after') throw Error('Acknowledgment interrupted');
    },
  };
  const submit = (booking = source, bill = draft) =>
    writeLocalSales(storage, locks, uid, snapshot => convertLocalSale(snapshot, booking, bill));
  const snapshot = () => readLocalSales(storage, uid);
  return { storage, submit, snapshot, failAt: (value?: typeof fail) => { fail = value; } };
}

test('local conversion writes both changes once and keeps legacy keys as a read-only fallback', async () => {
  const { storage, submit, snapshot } = fixture();
  assert.deepEqual(snapshot(), { bills: [], bookings: [source] });
  const expected = { ...draft, id: 'booking_source' };
  assert.deepEqual(await submit(), { status: 'created', bill: expected });
  assert.deepEqual(snapshot(), { bills: [expected], bookings: [] });
  assert.equal(storage.getItem(accountStorageKey(uid, 'nailSpaBookings')), JSON.stringify([source]));
  assert.deepEqual(await submit(), { status: 'already-completed' });
  assert.equal(snapshot().bills.reduce((sum, bill) => sum + bill.total, 0), draft.total);
});

test('a local storage rejection leaves neither half committed and can be retried', async () => {
  const { submit, snapshot, failAt } = fixture();
  failAt('before');
  for (let i = 0; i < 3; i++) await assert.rejects(submit(), /Write rejected/);
  assert.deepEqual(snapshot(), { bills: [], bookings: [source] });
  failAt();
  assert.equal((await submit()).status, 'created');
  assert.equal(snapshot().bills.length, 1);
  assert.equal(snapshot().bookings.length, 0);
});

test('after a lost acknowledgment or reload the committed snapshot still prevents duplicates', async () => {
  const { submit, snapshot, failAt } = fixture();
  failAt('after');
  await assert.rejects(submit(), /Acknowledgment interrupted/);
  failAt();
  assert.deepEqual(await submit(), { status: 'already-completed' });
  assert.equal(snapshot().bills.length, 1);
  assert.equal(snapshot().bookings.length, 0);
  assert.equal(snapshot().bills[0]?.total, draft.total);
});

test('concurrent local editors use the latest snapshot and only the winner records a bill', async () => {
  const { snapshot, submit } = fixture();
  const results = await Promise.all([
    submit(source, { ...draft, note: 'First' }), submit(source, { ...draft, note: 'Second' }),
  ]);
  assert.deepEqual(results.map(result => result.status), ['created', 'already-completed']);
  assert.equal(snapshot().bills[0]?.note, 'First');
  assert.equal(snapshot().bills.length, 1);
  assert.equal(snapshot().bookings.length, 0);
});

test('local conversion refuses a changed source and leaves existing records intact', async () => {
  const { submit, snapshot } = fixture();
  assert.deepEqual(await submit({ ...source, note: 'Stale snapshot' }), { status: 'conflict' });
  assert.deepEqual(snapshot(), { bills: [], bookings: [source] });
});

test('cloud conversion ticket survives reload for the same draft and acknowledges only once', async () => {
  const storage = fixture().storage;
  const first = await conversionTicket(storage, uid, 'source and exact draft');
  const reloaded = await conversionTicket(storage, uid, 'source and exact draft');
  const changed = await conversionTicket(storage, uid, 'source and changed draft');
  assert.equal(first.operation, reloaded.operation);
  assert.notEqual(first.operation, changed.operation);
  assert.equal(reloaded.acknowledge(), true);
  assert.equal(first.acknowledge(), false);
  assert.equal((await conversionTicket(storage, uid, 'source and exact draft')).acknowledge(), false);
});
