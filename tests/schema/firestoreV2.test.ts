import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp } from 'firebase/app';
import { applyActionCode, connectAuthEmulator, createUserWithEmailAndPassword, initializeAuth, inMemoryPersistence,
  reload, sendEmailVerification, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDocFromServer, initializeFirestore, memoryLocalCache, setDoc,
  serverTimestamp, terminate, disableNetwork, enableNetwork, setLogLevel, writeBatch } from 'firebase/firestore';
import { openV2Repository, type FirestoreV2Repository, type WriteAttempt } from '../../lib/data/firestoreRepositoryV2.ts';
import { customerRevenueKey, revenueByBusinessDay } from '../../lib/data/revenue.ts';
import { dashboardRange, reminderRange } from '../../lib/data/salesRanges.ts';
import { composeFirestoreV2 } from '../../scripts/composeFirestoreV2.ts';

const projectId = 'demo-nail-orangeui';
const authHost = '127.0.0.1:9099';
const firestoreHost = '127.0.0.1:8080';
const clients: ReturnType<typeof client>[] = [];
const repositories: FirestoreV2Repository[] = [];
const password = 'Synthetic!Only2026';
const op = () => crypto.randomUUID();

before(async () => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, firestoreHost);
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, authHost);
  setLogLevel('silent');
  const env = await initializeTestEnvironment({ projectId, firestore: {
    host: '127.0.0.1', port: 8080, rules: await composeFirestoreV2(),
  } });
  await env.cleanup();
});
after(async () => {
  repositories.forEach(repo => repo.close());
  await Promise.all(clients.map(async ({ db, app }) => { await terminate(db); await deleteApp(app); }));
});

function client() {
  const app = initializeApp({ projectId, apiKey: 'demo-key' }, op());
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  connectAuthEmulator(auth, 'http://' + authHost, { disableWarnings: true });
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { app, auth, db };
}

async function fixture() {
  const connection = client();
  clients.push(connection);
  const email = op() + '@example.com';
  const { user } = await createUserWithEmailAndPassword(connection.auth, email, password);
  await sendEmailVerification(user);
  const response = await fetch('http://' + authHost + '/emulator/v1/projects/' + projectId + '/oobCodes');
  assert.ok(response.ok);
  const { oobCodes } = await response.json() as { oobCodes: { email: string; oobCode: string }[] };
  const message = oobCodes.find(code => code.email === email);
  assert.ok(message);
  await applyActionCode(connection.auth, message.oobCode);
  await reload(user);
  await user.getIdToken(true);
  const repo = await openV2Repository(connection.db, connection.auth);
  repositories.push(repo);
  const path = (group: string, id: string) => doc(connection.db, 'users', user.uid, 'schemaV2', 'main', group, id);
  return { ...connection, repo, path, uid: user.uid, email };
}

const items = (count: number) => Array.from({ length: count }, (_, index) => ({
  id: 'line-' + index, serviceId: 'synthetic', name: 'Synthetic service', quantity: 3, price: 70_001,
}));
const sale = (count: number) => {
  const subtotal = count * 70_001;
  return { customerName: 'Khach gia', date: '2026-12-03T17:30:00.000Z', items: items(count),
    discountType: 'percent' as const, discountValue: 12.5, total: subtotal - Math.round(subtotal * 0.125) };
};

test('DB-07 reconciles a published attempt even after another edit, without adding revenue or revision', async () => {
  const { repo, path } = await fixture();
  const operation = op();
  const attempt: WriteAttempt = {};
  await repo.saveSale('bills', 'lost-reply', sale(2), null, operation, attempt);
  const first = (await repo.readOne('bills', 'lost-reply'))!;
  await repo.saveSale('bills', 'lost-reply', sale(3), first.version, op());
  for (let i = 0; i < 3; i++) {
    await repo.saveSale('bills', 'lost-reply', sale(2), null, operation, attempt);
  }
  const snapshot = await repo.exportSnapshot();
  assert.equal(snapshot.bills.length, 1);
  assert.equal(snapshot.bills[0].total, sale(3).total);
  assert.equal((await getDocFromServer(path('internal', 'dataRevision'))).get('revision'), 2);

  const edit = op();
  const changed = (await repo.readOne('bills', 'lost-reply'))!;
  const editAttempt: WriteAttempt = {};
  await repo.saveSale('bills', 'lost-reply', sale(4), changed.version, edit, editAttempt);
  const edited = (await repo.readOne('bills', 'lost-reply'))!;
  await repo.saveSale('bills', 'lost-reply', sale(5), edited.version, op());
  await repo.saveSale('bills', 'lost-reply', sale(4), changed.version, edit, editAttempt);
  assert.equal((await repo.readOne('bills', 'lost-reply'))?.data.total, sale(5).total);
  assert.equal((await getDocFromServer(path('internal', 'dataRevision'))).get('revision'), 4);
});

test('DB-07 preserves ambiguity after a delete or a superseding edit without a receipt', async () => {
  const { repo } = await fixture();
  const create = op();
  const creation: WriteAttempt = {};
  await repo.saveCustomer('identity', { name: 'Khách thử' }, null, create, creation);
  const original = (await repo.readOne('customers', 'identity'))!;
  const deletion: WriteAttempt = {};
  await repo.remove('customers', 'identity', original.version, deletion);
  await assert.rejects(repo.remove('customers', 'identity', original.version, deletion), { code: 'outcome-unknown' });
  await assert.rejects(repo.saveCustomer('identity', { name: 'Khách thử' }, null, create, creation), { code: 'outcome-unknown' });
  assert.equal(await repo.readOne('customers', 'identity'), null, 'an uncertain create must not resurrect a removed record');

  await repo.saveCustomer('identity', { name: 'Bản tạo lại' }, null, op());
  await assert.rejects(repo.saveCustomer('identity', { name: 'Bản sửa cũ' }, original.version, op()), { code: 'conflict' });
  await assert.rejects(repo.remove('customers', 'identity', original.version, deletion), { code: 'outcome-unknown' });
  const current = (await repo.readOne('customers', 'identity'))!;
  assert.equal(current.data.name, 'Bản tạo lại');
  assert.equal(current.version.revision, original.version.revision);
  assert.notEqual(current.version.createOperationId, original.version.createOperationId);

  const editAttempt: WriteAttempt = {};
  const edit = op();
  await repo.saveCustomer('identity', { name: 'Bản có phản hồi thất lạc' }, current.version, edit, editAttempt);
  const intermediate = (await repo.readOne('customers', 'identity'))!;
  await repo.saveCustomer('identity', { name: 'Bản mới nhất' }, intermediate.version, op());
  await assert.rejects(repo.saveCustomer('identity', { name: 'Bản có phản hồi thất lạc' }, current.version, edit, editAttempt),
    { code: 'outcome-unknown' });
  assert.equal((await repo.readOne('customers', 'identity'))?.data.name, 'Bản mới nhất');
});

test('DB-07 reuses the conversion attempt after a lost response and never converts a recreated booking', async () => {
  const { repo } = await fixture();
  await repo.saveSale('bookings', 'retry-conversion', sale(2), null, op());
  const original = (await repo.readOne('bookings', 'retry-conversion'))!;
  const attempt: WriteAttempt = {};
  const operation = op();
  assert.equal(await repo.convertBooking('retry-conversion', original.version, operation, attempt), 'booking_retry-conversion');
  assert.equal(await repo.convertBooking('retry-conversion', original.version, operation, attempt), 'booking_retry-conversion');
  const bill = (await repo.readOne('bills', 'booking_retry-conversion'))!;
  assert.equal(bill.version.createOperationId, operation);
  assert.equal(await repo.readOne('bookings', 'retry-conversion'), null);
  await repo.remove('bills', 'booking_retry-conversion', bill.version);
  await repo.saveSale('bookings', 'retry-conversion', sale(3), null, op());
  await assert.rejects(repo.convertBooking('retry-conversion', original.version, operation, attempt), { code: 'outcome-unknown' });
  assert.equal(await repo.readOne('bills', 'booking_retry-conversion'), null);
  assert.equal((await repo.readOne('bookings', 'retry-conversion'))?.data.total, sale(3).total);
});

test('edited booking conversion preserves the link, retries its own receipt and rejects a competing editor', async () => {
  const { repo, email, path } = await fixture();
  await repo.saveCustomer('linked', { name: 'Khách thử' }, null, op());
  const original = { ...sale(2), customerId: 'linked', note: 'Ghi chú lịch' };
  await repo.saveSale('bookings', 'edited', original, null, op());
  const booking = (await repo.readOne('bookings', 'edited'))!;
  const edited = { ...original, note: 'Ghi chú hóa đơn',
    items: [{ ...original.items[1], quantity: 2, price: 40000 },
      { id: 'new-line', serviceId: 'other', name: 'Dịch vụ mới', quantity: 1, price: 20000 }],
    total: 52500 };
  await assert.rejects(repo.convertBooking('edited', booking.version, op(), {}, { ...edited, total: -1 }),
    { code: 'invalid-data' });
  await assert.rejects(repo.convertBooking('edited', booking.version, op(), {}, { ...edited, customerId: undefined }),
    { code: 'invalid-data' });
  assert.deepEqual(await repo.detail('bookings', booking), { ...original, ...booking.data, items: original.items });
  assert.equal(await repo.readOne('bills', 'booking_edited'), null);
  await repo.saveSale('bookings', 'edited', { ...original, note: 'Lịch đã đổi' }, booking.version, op());
  await assert.rejects(repo.convertBooking('edited', booking.version, op(), {}, edited), { code: 'conflict' });
  const fresh = (await repo.readOne('bookings', 'edited'))!;

  const device = client();
  clients.push(device);
  await signInWithEmailAndPassword(device.auth, email, password);
  const other = await openV2Repository(device.db, device.auth);
  repositories.push(other);
  const attempt = {};
  const ticket = op();
  const otherAttempt = {};
  const otherTicket = op();
  const alternative = { ...edited, note: 'Lưu từ thiết bị khác' };
  const results = await Promise.allSettled([
    repo.convertBooking('edited', fresh.version, ticket, attempt, edited),
    other.convertBooking('edited', fresh.version, otherTicket, otherAttempt, alternative),
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  const rejected = results.find(result => result.status === 'rejected');
  assert.equal(rejected?.reason.code, 'conflict');
  const firstWon = results[0].status === 'fulfilled';
  const winner = firstWon ? edited : alternative;
  const bill = (await repo.readOne('bills', 'booking_edited'))!;
  assert.equal(bill.version.revision, 1);
  assert.equal((await getDocFromServer(path('bills', 'booking_edited'))).get('sourceBookingId'), 'edited');
  assert.equal(bill.data.customerId, 'linked');
  assert.deepEqual((await repo.detail('bills', bill)).items, winner.items);
  assert.equal(bill.data.note, winner.note);
  assert.equal(bill.data.total, winner.total);
  assert.equal(await repo.readOne('bookings', 'edited'), null);
  assert.equal((await repo.workspace()).bills.length, 1);
  // Reopen on the other client using only the persisted operation ID and draft.
  const reopenedAttempt: WriteAttempt = {};
  assert.equal(await (firstWon ? other : repo).convertBooking('edited', fresh.version,
    firstWon ? ticket : otherTicket, reopenedAttempt, winner), 'booking_edited');
  assert.equal(reopenedAttempt.conversionReplay, true);
  const final = await repo.workspace();
  assert.equal(final.bills.length, 1);
  assert.equal(final.bookings.length, 0);
  assert.equal(final.bills.reduce((sum, row) => sum + row.data.total, 0), winner.total);
});

test('conversion survives offline and a lost acknowledgment after the Emulator commits', async () => {
  const { db, repo, email } = await fixture();
  const draft = sale(3);
  await repo.saveSale('bookings', 'disconnect', draft, null, op());
  const original = (await repo.readOne('bookings', 'disconnect'))!;
  const operation = op();
  const attempt: WriteAttempt = {};

  await disableNetwork(db);
  await assert.rejects(repo.convertBooking('disconnect', original.version, operation, attempt, draft),
    { code: 'unavailable' });
  await enableNetwork(db);
  assert.equal(await repo.readOne('bills', 'booking_disconnect'), null);
  assert.ok(await repo.readOne('bookings', 'disconnect'));

  const publish = Reflect.get(repo, 'publish') as (...args: unknown[]) => Promise<unknown>;
  Reflect.set(repo, 'publish', async (...args: unknown[]) => {
    await publish.apply(repo, args);
    await disableNetwork(db);
    throw Object.assign(new Error('Lost reply after the publish transaction'), { code: 'unavailable' });
  });
  await assert.rejects(repo.convertBooking('disconnect', original.version, operation, attempt, draft),
    { code: 'outcome-unknown' });
  Reflect.set(repo, 'publish', publish);

  const device = client();
  clients.push(device);
  await signInWithEmailAndPassword(device.auth, email, password);
  const reopened = await openV2Repository(device.db, device.auth);
  repositories.push(reopened);
  for (let i = 0; i < 3; i++) {
    const reloaded: WriteAttempt = {};
    assert.equal(await reopened.convertBooking('disconnect', original.version, operation, reloaded, draft), 'booking_disconnect');
    assert.equal(reloaded.conversionReplay, true);
  }
  const final = await reopened.exportSnapshot();
  assert.equal(final.bookings.length, 0);
  assert.equal(final.bills.length, 1);
  assert.equal(final.bills[0].total, draft.total);
  assert.deepEqual(final.bills[0].items, draft.items);
  await enableNetwork(db);
});

test('conversion Rules reject standalone bills, incomplete deletes and non-owners', async () => {
  const { repo, uid, db, path } = await fixture();
  await repo.saveSale('bookings', 'atomic', sale(1), null, op());
  const { bookingCreatedAt, ...booking } = (await getDocFromServer(path('bookings', 'atomic'))).data()!;
  const marker = (await getDocFromServer(path('internal', 'dataRevision'))).get('revision');
  const ticket = op();
  const converted = { ...booking, date: serverTimestamp(), sourceBookingId: 'atomic',
    createOperationId: ticket, lastOperationId: ticket, revision: 1,
    createdAtServer: serverTimestamp(), updatedAt: serverTimestamp() };
  const batch = writeBatch(db);
  batch.set(path('internal', 'dataRevision'), { revision: marker + 1, updatedAt: serverTimestamp() });
  batch.set(path('bills', 'booking_atomic'), converted);
  await assert.rejects(batch.commit(), { code: 'permission-denied' });
  const incomplete = writeBatch(db);
  incomplete.delete(path('bookings', 'atomic'));
  await assert.rejects(incomplete.commit(), { code: 'permission-denied' });

  const snapshot = path('versions', ticket);
  await setDoc(snapshot, { group: 'bills', target: 'booking_atomic', expected: 1, count: 0, last: '', subtotal: 0,
    state: 'open', updatedAt: serverTimestamp(), base: '', mode: '', subject: '' });
  const { id: key, ...row } = items(1)[0];
  const stage = (quantity: number) => {
    const batch = writeBatch(db);
    batch.set(path('entries', ticket + ':' + key), { ...row, quantity, key, position: 0, version: ticket });
    batch.update(snapshot, { count: 1, last: key, subtotal: row.price, updatedAt: serverTimestamp() });
    return batch.commit();
  };
  await assert.rejects(stage(0), { code: 'permission-denied' });
  await stage(2);
  for (const invalid of [
    { total: sale(1).total + 1 },
    { customerId: 'unlinked' },
    { customerName: 12 },
    { revision: 2 },
    { sourceBookingId: 'missing' },
  ]) {
    const invalidConversion = writeBatch(db);
    invalidConversion.set(path('internal', 'dataRevision'), { revision: marker + 1, updatedAt: serverTimestamp() });
    invalidConversion.set(path('bills', 'booking_atomic'), { ...converted, versionId: ticket, ...invalid });
    invalidConversion.update(snapshot, { state: 'sealed', updatedAt: serverTimestamp() });
    invalidConversion.delete(path('bookings', 'atomic'));
    await assert.rejects(invalidConversion.commit(), { code: 'permission-denied' });
  }

  const outsider = await fixture();
  const unverified = client();
  clients.push(unverified);
  await createUserWithEmailAndPassword(unverified.auth, op() + '@example.com', password);
  for (const [connection, owner] of [[outsider, uid], [unverified, unverified.auth.currentUser!.uid]] as const) {
    const ref = (group: string, key: string) => doc(connection.db, 'users', owner, 'schemaV2', 'main', group, key);
    const denied = writeBatch(connection.db);
    denied.set(ref('internal', 'dataRevision'), { revision: marker + 1, updatedAt: serverTimestamp() });
    denied.set(ref('bills', 'booking_atomic'), converted);
    denied.delete(ref('bookings', 'atomic'));
    await assert.rejects(denied.commit(), { code: 'permission-denied' });
  }
  assert.ok(await repo.readOne('bookings', 'atomic'));
  assert.equal(await repo.readOne('bills', 'booking_atomic'), null);
  assert.equal((await getDocFromServer(snapshot)).get('state'), 'open');
});

test('DB-07 stops a read, write and export in flight when Auth switches to another UID', async () => {
  const a = await fixture();
  const b = await fixture();
  await a.repo.saveCustomer('only-a', { name: 'Chỉ tài khoản A' }, null, op());

  // Keep the three server reads pending until the real Auth Emulator changes the user.
  const readDocument = a.repo['readDocument'].bind(a.repo);
  const waiting = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  let entered = 0;
  a.repo['readDocument'] = async ref => {
    if (++entered === 3) waiting.resolve();
    await resume.promise;
    return readDocument(ref);
  };
  const results = Promise.allSettled([
    a.repo.readOne('customers', 'only-a'),
    a.repo.saveCustomer('not-sent', { name: 'Bản nháp A' }, null, op()),
    a.repo.exportSnapshot(),
  ]);
  try {
    await waiting.promise;
    await signInWithEmailAndPassword(a.auth, b.email, password);
    for (const result of await results) {
      assert.equal(result.status, 'rejected');
      assert.equal(result.reason.code, 'session-ended');
    }
    assert.equal(a.repo.readMetrics().activeListeners, 0);
    assert.equal((await b.repo.workspace()).customers.length, 0);
    const owner = await peer(a.email);
    assert.deepEqual((await owner.repo.workspace()).customers.map(row => row.data.id), ['only-a']);
  } finally {
    resume.resolve();
    a.repo['readDocument'] = readDocument;
  }
});

test('v2 publishes beyond all v1 bounds, preserves discount and sale details, and exports all groups', async () => {
  const { repo } = await fixture();
  let categories: { id: string; name: string }[] = [];
  let catalog: Awaited<ReturnType<typeof repo.workspace>>['categories'] = null;
  for (let i = 0; i < 22; i++) {
    const id = 'category-' + i;
    categories = [...categories, { id, name: 'Synthetic ' + i }];
    await repo.saveCategories(categories, catalog, 'add', id, op());
    catalog = (await repo.workspace()).categories;
  }
  assert.equal(catalog?.data.length, 22);
  await repo.saveCategories([...categories].reverse(), catalog, 'order', 'all', op());
  catalog = await repo.readOne('categories', 'catalog');
  await repo.saveCategories(catalog!.data.map(row => row.id === 'category-20' ? { ...row, name: 'Renamed' } : row),
    catalog, 'rename', 'category-20', op());
  catalog = await repo.readOne('categories', 'catalog');
  await repo.saveCategories(catalog!.data.filter(row => row.id !== 'category-0'), catalog, 'remove', 'category-0', op());
  await repo.saveSettings({ shopName: 'Synthetic shop', billTheme: 'gold' }, null, op());
  await repo.saveService('synthetic', {
    name: 'Synthetic', price: 0, priceType: 'variable',
    variants: Array.from({ length: 16 }, (_, i) => ({ id: 'v' + i, name: 'Variant ' + i, price: i })),
  }, null, op());
  await repo.saveCustomer('customer-a', { name: 'Khach gia' }, null, op());
  await repo.saveCustomer('customer-b', { name: 'Khach gia' }, null, op());
  await repo.saveSale('bills', 'bill-a', { ...sale(24), customerId: 'customer-a' }, null, op());
  await repo.saveSale('bookings', 'booking-a', { ...sale(24), customerId: 'customer-b' }, null, op());
  const summary = await repo.workspace();
  assert.equal(summary.bills[0].data.total, sale(24).total);
  assert.equal('items' in summary.bills[0].data, false);
  assert.equal(summary.services[0].data.variants, undefined);
  assert.equal(summary.bills[0].data.customerId, 'customer-a');
  assert.equal(summary.bookings[0].data.customerId, 'customer-b');
  assert.equal((await repo.detail('bills', summary.bills[0])).items.length, 24);
  const exported = await repo.exportSnapshot();
  assert.equal(exported.bills[0].items.length, 24);
  assert.equal(exported.bookings[0].items.length, 24);
  assert.equal(exported.services[0].variants?.length, 16);
  assert.equal(exported.categories[0].id, 'category-21');
  assert.equal(exported.categories.length, 21);
  assert.equal(exported.categories[1].name, 'Renamed');
  assert.equal(exported.customers.length, 2);
  assert.equal(exported.settings.billTheme, 'gold');
});

test('v2 resumes a partly staged sale and keeps incomplete children out of revenue', async () => {
  const { repo, db, path } = await fixture();
  const operation = op();
  const draft = path('versions', operation);
  await setDoc(draft, {
    group: 'bills', target: 'resumed', expected: 8, count: 0, last: '', subtotal: 0,
    state: 'open', updatedAt: serverTimestamp(), base: '', mode: '', subject: '',
  });
  const staged = writeBatch(db);
  const { id: key, ...row } = items(1)[0];
  staged.set(path('entries', operation + ':' + key), { ...row, key, position: 0, version: operation });
  staged.update(draft, { count: 1, last: key, subtotal: row.price, updatedAt: serverTimestamp() });
  await staged.commit();
  assert.equal((await repo.workspace()).bills.length, 0);
  await assert.rejects(setDoc(draft, { state: 'sealed', updatedAt: serverTimestamp() }, { merge: true }),
    { code: 'permission-denied' });
  await repo.saveSale('bills', 'resumed', sale(8), null, operation);
  const amount = { ...sale(1), date: '2026-12-03T16:59:00.000Z', discountType: 'amount' as const,
    discountValue: 100_000, total: 0 };
  await repo.saveSale('bills', 'zero-amount', amount, null, op());
  const summary = (await repo.workspace()).bills.map(({ data }) => data);
  assert.deepEqual([...revenueByBusinessDay(summary)], [['2026-12-04', sale(8).total], ['2026-12-03', 0]]);
  assert.notEqual(customerRevenueKey({ customerName: 'Same Name', customerId: 'one' }, true),
    customerRevenueKey({ customerName: 'Same Name', customerId: 'two' }, true));
  assert.notEqual(customerRevenueKey({ customerName: 'Same Name' }, true),
    customerRevenueKey({ customerName: 'Same Name', customerId: 'one' }, true));
});

test('v2 version publication and cleanup protect sealed snapshots and incomplete/category sets', async () => {
  const { repo, db, path, uid } = await fixture();
  const stranger = await fixture();
  assert.equal((await getDocFromServer(doc(db, 'users', uid, 'bills', 'not-yet-created'))).exists(), false);
  const cid = 'category-a';
  await repo.saveCategories([{ id: cid, name: 'Category A' }], null, 'add', cid, op());
  const before = (await repo.workspace()).categories!;
  await assert.rejects(repo.saveCategories([], before, 'order', 'all', op()));
  const retained = (await repo.workspace()).categories!;
  assert.deepEqual(retained.data, before.data);
  await assert.rejects(repo.discardVersion(before.versionId!), { code: 'permission-denied' });

  const old = op();
  await repo.saveSale('bills', 'item-a', sale(2), null, old);
  const oldEntry = path('entries', old + ':line-0');
  await assert.rejects(setDoc(oldEntry, { price: 0 }, { merge: true }), { code: 'permission-denied' });
  await assert.rejects(getDocFromServer(doc(stranger.db,
    'users', uid, 'schemaV2', 'main', 'entries', old + ':line-0')), { code: 'permission-denied' });
  const version = (await repo.workspace()).bills[0].version;
  const changed = op();
  await repo.saveSale('bills', 'item-a', sale(5), version, changed);
  await repo.discardVersion(old);
  assert.equal((await getDocFromServer(path('versions', old))).exists(), false);
  assert.equal((await getDocFromServer(oldEntry)).exists(), false);
  assert.equal((await repo.workspace()).bills[0].data.total, sale(5).total);
  const header = (await getDocFromServer(path('bills', 'item-a'))).data()!;
  const marker = (await getDocFromServer(path('internal', 'dataRevision'))).data()!;
  const batch = writeBatch(db);
  batch.set(path('bills', 'item-a'), { ...header, total: 1, revision: header.revision + 1, updatedAt: serverTimestamp() });
  batch.set(path('internal', 'dataRevision'), { revision: marker.revision + 1, updatedAt: serverTimestamp() });
  await assert.rejects(batch.commit(), { code: 'permission-denied' });
});

test('combined Rules deny unauthenticated and unverified clients in the v2 namespace', async () => {
  const pending = client();
  clients.push(pending);
  const email = op() + '@example.com';
  const { user } = await createUserWithEmailAndPassword(pending.auth, email, password);
  const workspace = 'users/' + user.uid + '/schemaV2/main';
  const marker = doc(pending.db, workspace, 'internal', 'dataRevision');
  await assert.rejects(getDocFromServer(marker), { code: 'permission-denied' });
  await assert.rejects(setDoc(marker, { revision: 1, updatedAt: serverTimestamp() }), { code: 'permission-denied' });
  await assert.rejects(openV2Repository(pending.db, pending.auth), { code: 'unverified-email' });
  await signOut(pending.auth);
  await assert.rejects(getDocFromServer(marker), { code: 'permission-denied' });
});

test('v2 network retry, conversion retry, deletions and account change use confirmed server state', async () => {
  const { repo, db, auth, email } = await fixture();
  const ticket = op();
  await disableNetwork(db);
  await assert.rejects(repo.saveSale('bookings', 'retry', sale(8), null, ticket), { code: 'unavailable' });
  await enableNetwork(db);
  await repo.saveSale('bookings', 'retry', sale(8), null, ticket);
  await repo.saveSale('bookings', 'retry', sale(8), null, ticket);
  const saved = (await repo.workspace()).bookings[0];
  const secondDevice = client();
  clients.push(secondDevice);
  await signInWithEmailAndPassword(secondDevice.auth, email, password);
  const secondRepository = await openV2Repository(secondDevice.db, secondDevice.auth);
  repositories.push(secondRepository);
  assert.deepEqual(await Promise.all([
    repo.convertBooking('retry', saved.version), secondRepository.convertBooking('retry', saved.version),
  ]), ['booking_retry', 'booking_retry']);
  assert.equal(await repo.convertBooking('retry', saved.version), 'booking_retry');
  const converted = await repo.workspace();
  assert.equal(converted.bookings.length, 0);
  assert.equal(converted.bills.length, 1);
  assert.equal((await repo.detail('bills', converted.bills[0])).items.length, 8);
  await repo.remove('bills', 'booking_retry', converted.bills[0].version);
  assert.equal((await repo.workspace()).bills.length, 0);
  const other = await fixture();
  await signInWithEmailAndPassword(auth, other.email, password);
  await assert.rejects(repo.workspace(), { code: 'session-ended' });
  await signOut(auth);
});

function deadline<T>(current: () => T | undefined, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      const data = current();
      if (data !== undefined) resolve(data);
      else if (Date.now() - start > 12_000) reject(new Error('Timed out waiting for ' + label));
      else setTimeout(tick, 30);
    };
    tick();
  });
}

const scope = { group: 'bills' } as const;

async function peer(email: string) {
  const device = client();
  clients.push(device);
  await signInWithEmailAndPassword(device.auth, email, password);
  const repo = await openV2Repository(device.db, device.auth);
  repositories.push(repo);
  return { ...device, repo };
}

test('DB-06 shares watchers, handles reconnect and isolates account changes with concurrent writes', async () => {
  const a = await fixture();
  const b = await peer(a.email);
  const stranger = await fixture();
  const result: number[] = [];
  let cached = false;
  let removed = false;
  let bTotal: number | undefined;
  let strangerCount: number | undefined;
  const errors: unknown[] = [];
  const watcher = {
    value: (page: { rows: { data: { total: number } }[] }, source: 'server' | 'cache') => {
      if (source === 'cache') cached = true;
      if (page.rows.length) result.push(page.rows[0].data.total);
      else if (result.length) removed = true;
    },
    error: (error: unknown) => errors.push(error),
  };
  const stopFirst = a.repo.observeSales(scope, 20, watcher);
  const shared = a.repo.observeSales(scope, 20, { ...watcher });
  assert.equal(a.repo.readMetrics().listenersStarted, 1);
  stopFirst();
  shared();
  const stop = a.repo.observeSales(scope, 20, { ...watcher });
  assert.equal(a.repo.readMetrics().listenersStarted, 1, 'same effect pass must reuse the watch');
  const stopPeer = b.repo.observeSales(scope, 20, {
    value: page => { bTotal = page.rows[0]?.data.total ?? 0; }, error: error => errors.push(error),
  });
  const stopStranger = stranger.repo.observeSales(scope, 20, {
    value: page => { strangerCount = page.rows.length; }, error: error => errors.push(error),
  });
  try {
    await deadline(() => strangerCount, 'other UID initial snapshot');
    await a.repo.saveSale('bills', 'sync-bill', sale(1), null, op());
    await deadline(() => bTotal === sale(1).total ? bTotal : undefined, 'peer create');
    await deadline(() => result.includes(sale(1).total) ? true : undefined, 'owner create confirmation');
    const revision = (await b.repo.readOne('bills', 'sync-bill'))!.version;
    const edits = await Promise.allSettled([
      a.repo.saveSale('bills', 'sync-bill', sale(2), revision, op()),
      b.repo.saveSale('bills', 'sync-bill', sale(3), revision, op()),
    ]);
    assert.equal(edits.filter(edit => edit.status === 'fulfilled').length, 1);
    assert.equal(edits.find(edit => edit.status === 'rejected')?.reason.code, 'conflict');
    const winner = (await b.repo.readOne('bills', 'sync-bill'))!;
    assert.equal(winner.version.revision, revision.revision + 1);
    await deadline(() => bTotal === winner.data.total ? bTotal : undefined, 'peer update');
    await deadline(() => result.includes(winner.data.total) ? true : undefined, 'owner update');

    await disableNetwork(a.db);
    const retry = op();
    try {
      await deadline(() => cached ? true : undefined, 'cached status');
      const original = result.at(-1);
      await b.repo.remove('bills', 'sync-bill', winner.version);
      assert.equal(result.at(-1), original);
      assert.equal(removed, false);
      await assert.rejects(a.repo.saveSale('bills', 'offline-bill', sale(2), null, retry), { code: 'unavailable' });
    } finally { await enableNetwork(a.db); }
    await deadline(() => removed ? true : undefined, 'server deletion after reconnect');
    assert.equal(a.repo.readMetrics().listenersStarted, 1, 'reconnect should retain the same SDK listener');
    await a.repo.saveSale('bills', 'offline-bill', sale(2), null, retry);
    await a.repo.saveSale('bills', 'offline-bill', sale(2), null, retry);
    assert.equal((await a.repo.readSales(scope)).rows.length, 1);
    assert.equal(strangerCount, 0);
    assert.deepEqual(errors, []);

    // The old repository and cursor are retired on a direct account switch.
    await signInWithEmailAndPassword(a.auth, stranger.email, password);
    assert.equal(a.repo.readMetrics().activeListeners, 0);
    await assert.rejects(a.repo.readSales(scope), { code: 'session-ended' });
    const switched = await openV2Repository(a.db, a.auth);
    repositories.push(switched);
    assert.equal((await switched.readSales(scope)).rows.length, 0);
    await signOut(a.auth);
    await assert.rejects(switched.readSales(scope), { code: 'session-ended' });
  } finally {
    stop(); stopPeer(); stopStranger();
  }
  await Promise.resolve();
  assert.equal(b.repo.readMetrics().activeListeners, 0);
  assert.equal(stranger.repo.readMetrics().activeListeners, 0);
});

async function fixtureHeaders(uid: string, billCount: number, bookingCount: number, details = false) {
  const env = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8080 } });
  try {
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const root = 'users/' + uid + '/schemaV2/main';
      const tied = new Date('2026-12-01T17:00:00Z');
      const earlier = new Date('2026-01-01T00:00:00Z');
      const otherSide = new Date('2026-12-01T16:59:59Z');
      const meta = { schemaVersion: 2, revision: 1, createOperationId: 'fixture', lastOperationId: 'fixture',
        createdAtServer: tied, updatedAt: tied };
      const writes: { path: string; value: object }[] = [
        { path: root + '/internal/dataRevision', value: { revision: 1, updatedAt: tied } },
        { path: root + '/settings/shop', value: { ...meta, shopName: 'Synthetic workspace', billTheme: 'gold' } },
      ];
      for (const [group, count] of [['bills', billCount], ['bookings', bookingCount]] as const) {
        for (let index = 0; index < count; index++) {
          const id = group + '-' + String(index).padStart(5, '0');
          const date = group === 'bills' ? (index < 12 ? tied : index === 12 ? otherSide : earlier)
            : index < 2 ? tied : earlier;
          writes.push({ path: root + '/' + group + '/' + id, value: {
            ...meta, customerName: index === count - 1 ? 'Archived MATCH' : 'Synthetic', date, total: 70001,
            versionId: id, ...(group === 'bookings' ? { bookingCreatedAt: tied } : {}),
          } });
          if (details) {
            const line = items(1)[0];
            writes.push({ path: root + '/versions/' + id, value: {
              group, target: id, expected: 1, count: 1, last: line.id, subtotal: line.price, state: 'sealed', updatedAt: tied,
              base: '', mode: '', subject: '',
            } });
            writes.push({ path: root + '/entries/' + id + ':' + line.id, value: {
              version: id, key: line.id, position: 0, serviceId: line.serviceId, name: line.name, price: line.price, quantity: line.quantity,
            } });
          }
        }
      }
      for (let index = 0; index < writes.length; index += 200) {
        const batch = db.batch();
        for (const item of writes.slice(index, index + 200)) batch.set(db.doc(item.path), item.value);
        await batch.commit();
      }
    });
  } finally { await env.cleanup(); }
}

test('DB-06 cursor ties, day bounds, historical search and untruncated export', async () => {
  const { uid, repo } = await fixture();
  await fixtureHeaders(uid, 205, 9, true);
  const today = { group: 'bills', dates: { from: '2026-12-02', through: '2026-12-02' } } as const;
  const firstPage = await repo.readSales(today, 5);
  const secondPage = await repo.readSales(today, 5, firstPage.next!);
  const thirdPage = await repo.readSales(today, 5, secondPage.next!);
  const rows = [...firstPage.rows, ...secondPage.rows, ...thirdPage.rows];
  assert.equal(rows.length, 12);
  assert.equal(new Set(rows.map(row => row.data.id)).size, rows.length);
  assert.deepEqual(rows.map(row => row.data.id), Array.from({ length: 12 }, (_, i) => 'bills-' + String(11 - i).padStart(5, '0')));
  assert.equal(thirdPage.next, null);
  assert.equal(revenueByBusinessDay(rows.map(row => row.data)).get('2026-12-02'), 70001 * 12);
  await assert.rejects(repo.readSales(scope, 5, firstPage.next!), { code: 'invalid-data' });

  const history = await repo.salesHistory(scope, 1);
  assert.equal(history.rows.length, 205);
  assert.equal(history.rows.filter(row => row.data.customerName.includes('MATCH')).length, 1);
  assert.strictEqual(await repo.salesHistory(scope, 1), history, 'unchanged historical scan is shared');
  const exported = await repo.exportSnapshot();
  assert.equal(exported.bills.length, 205);
  assert.equal(exported.bookings.length, 9);
  assert.ok(exported.bills.every(bill => bill.items.length === 1));

  const deleted = rows[6];
  await repo.remove('bills', deleted.data.id, deleted.version);
  await assert.rejects(repo.readSales(today, 5, firstPage.next!), { code: 'conflict' });
  const refreshed = await repo.readSales(today);
  assert.equal(refreshed.rows.length, 11);
  assert.ok(!refreshed.rows.some(row => row.data.id === deleted.data.id));
});

test('DB-06 measures small, medium and large header deliveries and listener lifetime', async () => {
  for (const [billCount, bookingCount] of [[30, 5], [300, 30], [1800, 180]]) {
    const { uid, repo, db, email } = await fixture();
    await fixtureHeaders(uid, billCount, bookingCount);
    // DB-05 uses exactly this same full workspace entry point.
    await repo.workspace('services');
    const before = repo.readMetrics();
    assert.equal(before.documents, billCount + bookingCount + 3);

    const remote = await peer(email);
    const counts: { settings?: number; due?: number; report?: number; list?: number } = {};
    const updates: number[] = [];
    let disconnected = false;
    let connection = false;
    const errors: unknown[] = [];
    const observer = { error: (error: unknown) => errors.push(error) };
    const stopSettings = repo.observeSettings({ ...observer, value: row => { counts.settings = Number(Boolean(row)); } });
    const stopDue = repo.observeSales({ group: 'bookings', dates: reminderRange('2026-12-02') },
      undefined, { ...observer, value: page => { counts.due = page.rows.length; } });
    const stopReport = repo.observeSales({ group: 'bills', dates: dashboardRange('2026-12-04') },
      undefined, { ...observer, value: page => { counts.report = page.rows.length; } });
    const startup = await deadline(() => Object.keys(counts).length === 3 ? repo.readMetrics() : undefined, 'startup metrics');
    assert.equal(startup.snapshotDocuments, 16);
    assert.equal(startup.activeListeners, 3);
    stopReport();
    const unwatch = repo.observeSales(scope, 20, {
      ...observer,
      value: (page, source) => {
        if (source === 'cache') disconnected = true;
        else if (disconnected) connection = true;
        counts.list = page.rows.length;
        updates.push(page.rows[0]?.data.total ?? 0);
      },
    });
    const navigation = await deadline(() => counts.list === 20 ? repo.readMetrics() : undefined, 'first list page');
    assert.equal(navigation.snapshotDocuments - startup.snapshotDocuments, 21);
    const recent = (await remote.repo.readOne('bills', 'bills-00011'))!;
    await remote.repo.saveSale('bills', recent.data.id, { ...sale(1), date: recent.data.date }, recent.version, op());
    const update = await deadline(() => updates.includes(sale(1).total) ? repo.readMetrics() : undefined, 'incremental update');
    assert.equal(update.changedDocuments - navigation.changedDocuments, 1);
    await disableNetwork(db);
    await deadline(() => disconnected ? true : undefined, 'temporary disconnect');
    await enableNetwork(db);
    const reconnect = await deadline(() => connection ? repo.readMetrics() : undefined, 'reconnect');
    assert.equal(reconnect.listenersStarted, navigation.listenersStarted);
    assert.deepEqual(errors, []);
    console.log('DB06_SIZE', JSON.stringify({
      bills: billCount, bookings: bookingCount, beforeOpen: before.documents,
      afterOpen: startup.snapshotDocuments, navigation: navigation.snapshotDocuments - startup.snapshotDocuments,
      update: update.changedDocuments - navigation.changedDocuments,
      reconnectSnapshot: reconnect.snapshotDocuments - update.snapshotDocuments, active: reconnect.activeListeners,
    }));
    unwatch(); stopSettings(); stopDue();
    await Promise.resolve();
    assert.equal(repo.readMetrics().activeListeners, 0);
  }
});

test('DB-06 syncs active catalog, settings and customer scopes across devices', async () => {
  const owner = await fixture();
  const viewer = await peer(owner.email);
  const errors: unknown[] = [];
  let shop: string | undefined;
  let customers: string[] | undefined;
  let customerCreatedAt: string | undefined;
  let customerName: string | undefined;
  let variants: number | undefined;
  let order: string[] | undefined;
  const error = (reason: unknown) => errors.push(reason);
  const stop = [
    viewer.repo.observeSettings({ error, value: row => { shop = row?.data.shopName ?? ''; } }),
    viewer.repo.observeCustomers({ error, value: rows => {
      customers = rows.map(row => row.data.id);
      const remote = rows.find(row => row.data.id === 'remote-customer');
      customerCreatedAt = remote?.data.createdAt;
      customerName = remote?.data.name;
    } }),
    viewer.repo.observeServices({ error, value: rows => { variants = rows[0]?.data.variants?.length ?? 0; } }),
    viewer.repo.observeCategories({ error, value: row => { order = row?.data.map(category => category.id) ?? []; } }),
  ];
  try {
    await deadline(() => shop !== undefined && customers && order && variants !== undefined ? true : undefined, 'catalog initial state');
    await owner.repo.saveSettings({ shopName: 'Updated shop', billTheme: 'gold' }, null, op());
    await owner.repo.saveCustomer('remote-customer', { name: 'Synthetic remote' }, null, op());
    const category = { id: 'remote-category', name: 'Remote category' };
    await owner.repo.saveCategories([category], null, 'add', category.id, op());
    await owner.repo.saveService('remote-service', { name: 'Synthetic service', price: 0, priceType: 'variable',
      categoryId: category.id, variants: [{ id: 'remote-variant', name: 'Synthetic variant', price: 10000 }] }, null, op());
    await deadline(() => shop === 'Updated shop' && customers?.includes('remote-customer') && order?.[0] === category.id
      && variants === 1 ? true : undefined, 'remote scoped changes');
    const createdAt = customerCreatedAt;
    assert.ok(createdAt && Number.isFinite(Date.parse(createdAt)));
    const customer = await owner.repo.readOne('customers', 'remote-customer');
    await owner.repo.saveCustomer('remote-customer', { name: 'Synthetic renamed' }, customer!.version, op());
    await deadline(() => customerName === 'Synthetic renamed' ? true : undefined, 'remote customer edit');
    assert.equal(customerCreatedAt, createdAt);
    assert.deepEqual(errors, []);
  } finally { stop.forEach(unsubscribe => unsubscribe()); }
  await Promise.resolve();
  assert.equal(viewer.repo.readMetrics().activeListeners, 0);
});
