import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp } from 'firebase/app';
import { applyActionCode, connectAuthEmulator, createUserWithEmailAndPassword, initializeAuth, inMemoryPersistence,
  reload, sendEmailVerification, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDocFromServer, initializeFirestore, memoryLocalCache, setDoc,
  serverTimestamp, terminate, disableNetwork, enableNetwork, setLogLevel, writeBatch } from 'firebase/firestore';
import { openV2Repository, type FirestoreV2Repository } from '../../lib/data/firestoreRepositoryV2.ts';
import { customerRevenueKey, revenueByBusinessDay } from '../../lib/data/revenue.ts';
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
