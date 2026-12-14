import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  applyActionCode, connectAuthEmulator, createUserWithEmailAndPassword, inMemoryPersistence, initializeAuth,
  reload, sendEmailVerification, signInWithEmailAndPassword, signOut, type Auth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator, disableNetwork, enableNetwork, initializeFirestore, memoryLocalCache,
  setLogLevel, terminate, type Firestore,
} from 'firebase/firestore';
import { businessDate, businessDateBounds } from '../../lib/data/businessDates.ts';
import { firestoreEmulator } from '../../lib/firestore.ts';
import { openFirestoreRepository } from '../../lib/data/firestoreRepository.ts';
import type { DataRepository, DocumentId, Draft, Group, RepositoryErrorCode } from '../../lib/data/repository.ts';

const { projectId, host, port } = firestoreEmulator;
const authHost = '127.0.0.1:9099';
const password = 'Synthetic!Pass123';
interface Client { app: FirebaseApp; auth: Auth; db: Firestore }
const repos: DataRepository[] = [];
const clients: Client[] = [];
let sequence = 0;

before(() => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, host + ':' + port);
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, authHost);
  setLogLevel('silent');
});

after(async () => {
  for (const repo of repos) repo.close();
  await Promise.all(clients.map(async ({ app, db }) => {
    await terminate(db);
    await deleteApp(app);
  }));
});

function newClient(): Client {
  const app: FirebaseApp = initializeApp({ projectId, apiKey: 'demo-api-key' }, 'repository-test-' + ++sequence);
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  connectAuthEmulator(auth, 'http://' + authHost, { disableWarnings: true });
  connectFirestoreEmulator(db, host, port);
  const testClient = { app, auth, db };
  clients.push(testClient);
  return testClient;
}

async function register(client: Client, verified: boolean) {
  const email = 'fixture-' + crypto.randomUUID() + '@example.com';
  const { user } = await createUserWithEmailAndPassword(client.auth, email, password);
  if (verified) {
    await sendEmailVerification(user);
    const response = await fetch('http://' + authHost + '/emulator/v1/projects/' + projectId + '/oobCodes');
    assert.equal(response.ok, true);
    const payload: { oobCodes: { email: string; oobCode: string }[] } = await response.json();
    const message = payload.oobCodes.find(entry => entry.email === email);
    assert.ok(message);
    await applyActionCode(client.auth, message.oobCode);
    await reload(user);
    await user.getIdToken(true);
    assert.equal(user.emailVerified, true);
  }
  return { email, uid: user.uid };
}

async function open(client: Client) {
  const repo = await openFirestoreRepository(client.db, client.auth);
  repos.push(repo);
  return repo;
}

async function fixture() {
  const client = newClient();
  const account = await register(client, true);
  return { client, account, repo: await open(client) };
}

const item = { id: 'line-1', serviceId: 'service1', name: 'Dich vu gia', price: 120_000, quantity: 2 };
const baseSale = {
  customerName: 'Khach gia', date: '2026-12-04T00:30:00+07:00',
  items: [item], discountType: 'percent' as const, discountValue: 25, total: 90_000,
};
const shop = { shopName: 'Tiem gia', billTheme: 'blue' as const, categoryOrder: [] };
const notAllowed = (code: RepositoryErrorCode) => ({ name: 'RepositoryError', code });

async function create<G extends Group>(repo: DataRepository, group: G, data: Draft<G>) {
  const ticket = repo.reserveCreate(group);
  const reply = await repo.create(ticket, data);
  assert.equal(reply.id, ticket.id);
  assert.equal(reply.status, 'confirmed');
  assert.ok(reply.version);
  return { id: ticket.id, version: reply.version, ticket };
}

async function read<G extends Group>(repo: DataRepository, group: G, id: DocumentId<G>) {
  const state = await repo.get(group, id);
  assert.equal(state.source, 'server');
  assert.ok(state.data);
  return state.data;
}

test('CRUD and converters cover all six groups, preserve optional values and read confirmed timestamps', async () => {
  const { repo } = await fixture();
  const customer = await create(repo, 'customers', { name: 'Khach gia', phone: '0001', dob: '2000-02-29' });
  const category = await create(repo, 'categories', { name: 'Danh muc' });
  const settings = await create(repo, 'settings', { ...shop, categoryOrder: [category.id], defaultsVersion: 1 });
  const service = await create(repo, 'services', {
    name: 'Dich vu', price: 0, priceType: 'variable', allowQuantity: true, categoryId: category.id,
    variants: [{ id: 'v1', name: 'Lua chon', price: 60_000 }],
  });
  const bill = await create(repo, 'bills', { ...baseSale, customerId: customer.id, note: '' });
  const booking = await create(repo, 'bookings', { ...baseSale, customerId: customer.id });
  const billState = await read(repo, 'bills', bill.id);
  assert.equal(billState.data.date, '2026-12-03T17:30:00.000Z');
  assert.equal(billState.data.total, 90_000);
  assert.deepEqual(billState.data.items, [item]);
  assert.equal(billState.data.note, '');
  assert.equal(billState.createdAt, billState.updatedAt);
  assert.equal((await read(repo, 'bookings', booking.id)).data.createdAt, (await read(repo, 'bookings', booking.id)).createdAt);
  assert.equal((await read(repo, 'customers', customer.id)).data.dob, '2000-02-29');
  assert.equal((await read(repo, 'services', service.id)).data.categoryId, category.id);
  assert.deepEqual((await read(repo, 'settings', 'shop')).data.categoryOrder, [category.id]);

  const updatedBill = await repo.update('bills', bill.id, bill.version, { note: undefined });
  const updatedBooking = await repo.update('bookings', booking.id, booking.version, { note: 'Doi lich' });
  const updatedCustomer = await repo.update('customers', customer.id, customer.version, { phone: undefined });
  const updatedCategory = await repo.update('categories', category.id, category.version, { name: 'Danh muc moi' });
  const updatedService = await repo.update('services', service.id, service.version, { allowQuantity: false });
  const updatedSettings = await repo.update('settings', 'shop', settings.version, { billTheme: 'gold' });
  assert.equal(updatedBill.version?.revision, 2);
  assert.equal((await read(repo, 'bills', bill.id)).data.note, undefined);
  assert.equal((await read(repo, 'bookings', booking.id)).data.note, 'Doi lich');
  assert.equal((await read(repo, 'customers', customer.id)).data.phone, undefined);
  assert.equal((await read(repo, 'categories', category.id)).data.name, 'Danh muc moi');
  assert.equal((await read(repo, 'services', service.id)).data.allowQuantity, false);
  assert.equal((await read(repo, 'settings', 'shop')).data.billTheme, 'gold');
  assert.equal((await read(repo, 'bills', bill.id)).version.createOperationId, bill.version.createOperationId);

  await repo.delete('bills', bill.id, updatedBill.version!);
  await repo.delete('bookings', booking.id, updatedBooking.version!);
  await repo.delete('customers', customer.id, updatedCustomer.version!);
  await repo.delete('categories', category.id, updatedCategory.version!);
  await repo.delete('services', service.id, updatedService.version!);
  await repo.delete('settings', 'shop', updatedSettings.version!);
  for (const group of ['bills', 'bookings', 'customers', 'categories', 'services'] as const) {
    assert.equal((await repo.list(group)).data.records.length, 0);
  }
  assert.equal((await repo.get('settings', 'shop')).data, null);
});

test('session requires a verified user, isolates UIDs, and closes pending reads and subscriptions on sign-out or direct switch', async () => {
  const client = newClient();
  await assert.rejects(open(client), notAllowed('unauthenticated'));
  const first = await register(client, false);
  await assert.rejects(open(client), notAllowed('unverified-email'));
  await signOut(client.auth);
  const a = await register(client, true);
  const repoA = await open(client);
  const own = await create(repoA, 'customers', { name: 'Du lieu A' });
  let updates = 0;
  const dataReady = Promise.withResolvers<void>();
  repoA.subscribe('customers', {}, result => {
    updates++;
    assert.equal(result.data.records[0]?.data.id, own.id);
    dataReady.resolve();
  }, dataReady.reject);
  await dataReady.promise;
  const abandoned = repoA.reserveCreate('customers');
  const write = assert.rejects(repoA.create(abandoned, { name: 'Trong luc dang xuat' }), notAllowed('session-ended'));
  const pending = repoA.get('customers', own.id);
  const notFromOldSession = assert.rejects(pending, notAllowed('session-ended'));
  await signOut(client.auth);
  await Promise.all([notFromOldSession, write]);
  await assert.rejects(repoA.get('customers', own.id, 'cache'), notAllowed('session-ended'));
  assert.throws(() => repoA.reserveCreate('bills'), notAllowed('session-ended'));

  const b = await register(client, true);
  assert.notEqual(a.uid, b.uid);
  assert.notEqual(first.uid, b.uid);
  const repoB = await open(client);
  assert.equal(repoB.uid, b.uid);
  assert.equal((await repoB.get('customers', own.id)).data, null);
  assert.equal((await repoB.list('customers')).data.records.length, 0);
  const ownB = await create(repoB, 'customers', { name: 'Du lieu B' });
  await assert.rejects(repoB.create(own.ticket, { name: 'Sai phien' }), notAllowed('invalid-data'));
  assert.equal(updates, 1);

  await signInWithEmailAndPassword(client.auth, a.email, password);
  await assert.rejects(repoB.get('customers', ownB.id), notAllowed('session-ended'));
  const fresh = await open(client);
  await assert.rejects(fresh.get('customers', own.id, 'cache'), notAllowed('unavailable'));
  assert.equal((await read(fresh, 'customers', own.id)).data.name, 'Du lieu A');
  assert.equal((await fresh.get('customers', ownB.id)).data, null);
  assert.equal((await fresh.get('customers', abandoned.id)).data, null);
});

test('concurrent edits and recreated settings detect stale revisions, and repeated create uses the same receipt', async () => {
  const { client, repo, account } = await fixture();
  const customer = await create(repo, 'customers', { name: 'Khach cu' });
  const duplicate = await repo.create(customer.ticket, { name: 'Khach cu' });
  assert.deepEqual(duplicate.version, customer.version);
  await assert.rejects(repo.create(customer.ticket, { name: 'Payload khac' }), notAllowed('conflict'));

  const second = newClient();
  await signInWithEmailAndPassword(second.auth, account.email, password);
  const other = await open(second);
  const results = await Promise.allSettled([
    repo.update('customers', customer.id, customer.version, { name: 'Thiet bi A' }),
    other.update('customers', customer.id, customer.version, { name: 'Thiet bi B' }),
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  const rejected = results.find(result => result.status === 'rejected');
  assert.equal(rejected?.reason.code, 'conflict');
  await assert.rejects(repo.delete('customers', customer.id, customer.version), notAllowed('conflict'));

  const initial = await create(repo, 'settings', shop);
  await repo.delete('settings', 'shop', initial.version);
  await assert.rejects(repo.create(initial.ticket, shop), notAllowed('conflict'));
  const recreated = await create(repo, 'settings', { ...shop, shopName: 'Tiem moi' });
  assert.equal(recreated.version.revision, initial.version.revision);
  await assert.rejects(repo.update('settings', 'shop', initial.version, { shopName: 'Ghi de' }), notAllowed('conflict'));
  assert.equal((await read(repo, 'settings', 'shop')).data.shopName, 'Tiem moi');
  assert.equal(client.auth.currentUser?.uid, account.uid);
});

test('concurrent booking conversion creates one fixed bill, retains snapshot, and retry returns the same bill', async () => {
  const { repo, account } = await fixture();
  const second = newClient();
  await signInWithEmailAndPassword(second.auth, account.email, password);
  const other = await open(second);
  const booking = await create(repo, 'bookings', { ...baseSale, note: 'Lich thu' });
  const changed = await repo.update('bookings', booking.id, booking.version, { note: 'Da sua' });
  await assert.rejects(repo.convertBooking(booking.id, booking.version), notAllowed('conflict'));
  assert.ok((await repo.get('bookings', booking.id)).data);
  assert.equal((await repo.list('bills')).data.records.length, 0);
  const [first, secondResult] = await Promise.all([
    repo.convertBooking(booking.id, changed.version!), other.convertBooking(booking.id, changed.version!),
  ]);
  assert.deepEqual(first, secondResult);
  assert.deepEqual(await repo.convertBooking(booking.id, changed.version!), first);
  assert.equal((await repo.get('bookings', booking.id)).data, null);
  const billState = await read(repo, 'bills', first.id);
  assert.equal(first.id, 'booking_' + booking.id);
  assert.equal(billState.data.sourceBookingId, booking.id);
  assert.equal(billState.data.total, baseSale.total);
  assert.equal(billState.data.note, 'Da sua');
  assert.deepEqual(billState.data.items, [item]);
  assert.equal((await repo.list('bills')).data.records.length, 1);
});

test('uses session RAM only, rejects failed network and permission writes, and never touches Local Storage', async () => {
  const { client, repo } = await fixture();
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const original = new Map([['nailSpaBills', '[{"id":"legacy"}]'], ['nailSpa:account:test:nailSpaBookings', '[]']]);
  const beforeStorage = [...original];
  let accesses = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, get() { accesses++; return original; },
  });
  try {
    const customer = await create(repo, 'customers', { name: 'Khach RAM' });
    const firstPage = await repo.list('customers');
    firstPage.data.records[0].data.name = 'Changed by caller';
    await disableNetwork(client.db);
    assert.equal((await repo.list('customers', {}, 'cache')).data.records[0].data.name, 'Khach RAM');
    assert.equal((await repo.get('customers', customer.id, 'cache')).source, 'cache');
    const ticket = repo.reserveCreate('customers');
    await assert.rejects(repo.create(ticket, { name: 'Khong co mang' }), notAllowed('unavailable'));
    await assert.rejects(repo.get('customers', customer.id), notAllowed('unavailable'));
    await enableNetwork(client.db);
    assert.equal((await repo.get('customers', ticket.id)).data, null);
    const retry = await repo.create(ticket, { name: 'Khong co mang' });
    assert.equal(retry.status, 'confirmed');
    assert.equal((await read(repo, 'customers', ticket.id)).data.name, 'Khong co mang');
    const fakeId = repo.reserveCreate('customers').id;
    await assert.rejects(repo.create(repo.reserveCreate('bills'), { ...baseSale, customerId: fakeId }),
      notAllowed('permission-denied'));
    assert.equal((await repo.list('bills')).data.records.length, 0);
    assert.equal(accesses, 0);
    assert.deepEqual([...original], beforeStorage);
  } finally {
    await enableNetwork(client.db);
    if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('rejects data over schema limits without truncation, and category/order writes are atomic', async () => {
  const { repo } = await fixture();
  const items = Array.from({ length: 6 }, (_, index) => ({ ...item, id: 'i' + index }));
  await create(repo, 'bills', { ...baseSale, items, total: 540_000 });
  await assert.rejects(repo.create(repo.reserveCreate('bills'), { ...baseSale, items: [...items, { ...item, id: 'i6' }] }),
    notAllowed('invalid-data'));
  const variants = Array.from({ length: 6 }, (_, index) => ({ id: 'v' + index, name: 'Lua chon', price: 20 }));
  const service = await create(repo, 'services', { name: 'Dich vu', price: 0, priceType: 'variable', variants });
  assert.equal((await read(repo, 'services', service.id)).data.variants?.length, 6);
  await assert.rejects(repo.update('services', service.id, service.version, {
    variants: [...variants, { id: 'v6', name: 'Lua chon', price: 20 }],
  }), notAllowed('invalid-data'));

  const order = Array.from({ length: 20 }, (_, index) => 'cat-' + index);
  const settings = await create(repo, 'settings', { ...shop, categoryOrder: order });
  const uncreated = repo.reserveCreate('categories');
  await assert.rejects(repo.addCategory(uncreated, { name: 'Vuot gioi han' }, settings.version), notAllowed('invalid-data'));
  assert.equal((await repo.get('categories', uncreated.id)).data, null);
  assert.deepEqual((await read(repo, 'settings', 'shop')).data.categoryOrder, order);
  const resetOrder = await repo.update('settings', 'shop', settings.version, { categoryOrder: [] });
  const added = await repo.addCategory(uncreated, { name: 'Danh muc moi' }, resetOrder.version!);
  assert.deepEqual(await repo.addCategory(uncreated, { name: 'Danh muc moi' }, resetOrder.version!), added);
  const afterAdd = await read(repo, 'settings', 'shop');
  assert.deepEqual(afterAdd.data.categoryOrder, [added.id]);
  await assert.rejects(repo.reorderCategories([], afterAdd.version), notAllowed('invalid-data'));
  const reordered = await repo.reorderCategories([added.id], afterAdd.version);
  await repo.removeCategory(added.id, added.version!, reordered.version!);
  assert.equal((await repo.get('categories', added.id)).data, null);
  assert.deepEqual((await read(repo, 'settings', 'shop')).data.categoryOrder, []);
});

test('only linked active bookings change on customer rename and deletion; duplicate names and history are retained', async () => {
  const { repo } = await fixture();
  const a = await create(repo, 'customers', { name: baseSale.customerName });
  const b = await create(repo, 'customers', { name: baseSale.customerName });
  const past = await create(repo, 'bookings', { ...baseSale, customerId: a.id, date: '2026-11-30T10:00:00+07:00' });
  const future = await create(repo, 'bookings', { ...baseSale, customerId: a.id });
  const other = await create(repo, 'bookings', { ...baseSale, customerId: b.id });
  const freeText = await create(repo, 'bookings', baseSale);
  const historical = await create(repo, 'bills', { ...baseSale, customerId: a.id });
  const cutoff = '2026-12-01T00:00:00+07:00';
  const updated = await repo.renameCustomer(a.id, a.version, 'Ten da doi', cutoff);
  assert.equal((await read(repo, 'bookings', future.id)).data.customerName, 'Ten da doi');
  for (const id of [past.id, other.id, freeText.id]) {
    assert.equal((await read(repo, 'bookings', id)).data.customerName, baseSale.customerName);
  }
  await repo.deleteCustomerWithRecords(a.id, updated.version!, cutoff);
  assert.equal((await repo.get('customers', a.id)).data, null);
  assert.equal((await repo.get('bookings', future.id)).data, null);
  assert.ok((await repo.get('customers', b.id)).data);
  assert.ok((await repo.get('bookings', past.id)).data);
  const bill = await read(repo, 'bills', historical.id);
  assert.equal(bill.data.customerName, baseSale.customerName);
  assert.equal(bill.data.customerId, a.id);
  assert.equal(bill.data.total, baseSale.total);
});

test('customer fan-out stays atomic at the configured boundary and rejects overflow', async () => {
  const { repo } = await fixture();
  const customer = await create(repo, 'customers', { name: baseSale.customerName });
  const linked = [];
  for (let i = 0; i < 9; i++) linked.push(await create(repo, 'bookings', { ...baseSale, customerId: customer.id }));
  const cutoff = '2026-12-01T00:00:00+07:00';
  await assert.rejects(repo.renameCustomer(customer.id, customer.version, 'Ten moi', cutoff), notAllowed('operation-limit'));
  await assert.rejects(repo.deleteCustomerWithRecords(customer.id, customer.version, cutoff), notAllowed('operation-limit'));
  assert.equal((await read(repo, 'customers', customer.id)).data.name, baseSale.customerName);
  assert.equal((await repo.list('bookings', { customerId: customer.id })).data.records.length, 9);
  await repo.delete('bookings', linked[8].id, linked[8].version);
  const updated = await repo.renameCustomer(customer.id, customer.version, 'Ten moi', cutoff);
  const active = (await repo.list('bookings', { customerId: customer.id })).data.records;
  assert.equal(active.length, 8);
  assert.ok(active.every(record => record.data.customerName === 'Ten moi'));
  await repo.deleteCustomerWithRecords(customer.id, updated.version!, cutoff);
  assert.equal((await repo.list('bookings', { customerId: customer.id })).data.records.length, 0);
});

test('date range uses Ho Chi Minh midnight, cursors keep stable ties, and export returns the six legacy keys', async () => {
  const { repo } = await fixture();
  assert.equal(businessDate('2026-11-30T17:00:00.000Z'), '2026-12-01');
  assert.deepEqual(businessDateBounds({ from: '2026-12-01', through: '2026-12-31' }), {
    start: new Date('2026-11-30T17:00:00.000Z'), end: new Date('2026-12-31T17:00:00.000Z'),
  });
  assert.throws(() => businessDateBounds({ from: '2026-02-29', through: '2026-03-01' }), notAllowed('invalid-data'));
  const customer = await create(repo, 'customers', { name: baseSale.customerName });
  const noon = { ...baseSale, customerId: customer.id, date: '2026-11-30T17:00:00.000Z' };
  const a = await create(repo, 'bills', noon);
  const b = await create(repo, 'bills', noon);
  await create(repo, 'bills', { ...noon, date: '2026-12-01T17:00:00.000Z' });
  await create(repo, 'bills', { ...noon, date: '2026-11-30T16:59:59.999Z' });
  const filter = { limit: 1, customerId: customer.id, businessDates: { from: '2026-12-01', through: '2026-12-01' } };
  const first = await repo.list('bills', filter);
  assert.ok(first.data.next);
  const next = await repo.list('bills', { ...filter, after: first.data.next });
  assert.equal(next.data.next, null);
  assert.deepEqual(new Set([first.data.records[0].data.id, next.data.records[0].data.id]), new Set([a.id, b.id]));
  await assert.rejects(repo.list('bookings', { after: first.data.next }), notAllowed('invalid-data'));
  const snapshot = await repo.exportSnapshot();
  assert.deepEqual(Object.keys(snapshot), ['bills', 'bookings', 'customers', 'services', 'categories', 'settings']);
  assert.equal(snapshot.bills.length, 4);
  assert.equal(snapshot.customers[0].id, customer.id);
  assert.equal('customerId' in snapshot.bills[0], false);
  assert.equal('revision' in snapshot.bills[0], false);
});

test('server export includes all documents across its internal page size', async () => {
  const { repo } = await fixture();
  const emulator = await initializeTestEnvironment({ projectId, firestore: { host, port } });
  try {
    await emulator.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const batch = db.batch();
      const now = new Date();
      for (let index = 0; index < 105; index++) {
        batch.set(db.doc('users/' + repo.uid + '/customers/fixture-' + index), {
          name: 'Khach gia ' + index, schemaVersion: 1, revision: 1, createOperationId: 'seed-fixture',
          createdAtServer: now, updatedAt: now,
        });
      }
      batch.set(db.doc('users/' + repo.uid + '/internal/dataRevision'), { revision: 1, updatedAt: now });
      await batch.commit();
    });
    const exported = await repo.exportSnapshot();
    assert.equal(exported.customers.length, 105);
    assert.equal(new Set(exported.customers.map(customer => customer.id)).size, 105);
  } finally {
    await emulator.cleanup();
  }
});
