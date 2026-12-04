import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteApp } from 'firebase/app';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import { doc as sdkDoc, getDocFromServer, setLogLevel } from 'firebase/firestore';
import { firestoreEmulator, getFirestoreEmulator } from '../../lib/firestore.ts';

const { FieldValue, Timestamp } = firebase.firestore;
const alice = 'test-alice';
const bob = 'test-bob';
const base = `users/${alice}`;
const date = Timestamp.fromDate(new Date('2026-12-04T05:00:00Z'));

let env: RulesTestEnvironment;
let aliceDb: firebase.firestore.Firestore;

before(async () => {
  const { projectId, host, port } = firestoreEmulator;
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, `${host}:${port}`,
    'Run npm run test:rules to start the dedicated loopback Firestore Emulator.');
  setLogLevel('error');
  env = await initializeTestEnvironment({
    projectId,
    firestore: {
      host,
      port,
      rules: await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8'),
    },
  });
  aliceDb = env.authenticatedContext(alice, { email_verified: true }).firestore();
});

beforeEach(async () => {
  await env.clearFirestore();
});

after(async () => {
  await env?.cleanup();
});

function metadata() {
  return {
    schemaVersion: 1,
    revision: 1,
    createdAtServer: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createOperationId: 'operation-1',
  };
}

function revised(revision: number) {
  return { revision, updatedAt: FieldValue.serverTimestamp() };
}

function saleFields() {
  return {
    customerName: 'Khách thử',
    date,
    items: [{ id: 'line-1', serviceId: 'service1', name: 'Dịch vụ thử', price: 100000, quantity: 1 }],
    total: 100000,
  };
}

const fixtures = {
  'bills/bill1': () => ({ ...saleFields(), ...metadata() }),
  'bookings/booking1': () => ({ ...saleFields(), bookingCreatedAt: FieldValue.serverTimestamp(), ...metadata() }),
  'customers/customer1': () => ({ name: 'Khách thử', phone: '00000000', dob: '2000-12-04', ...metadata() }),
  'services/service1': () => ({
    name: 'Dịch vụ thử', price: 100000, priceType: 'fixed', allowQuantity: true, ...metadata(),
  }),
  'categories/category1': () => ({ name: 'Danh mục thử', ...metadata() }),
  'settings/shop': () => ({
    shopName: 'Tiệm thử', billTheme: 'default', categoryOrder: ['category1'], ...metadata(),
  }),
};

const fixtureEntries = Object.entries(fixtures);

function commit(
  db: firebase.firestore.Firestore,
  uid: string,
  revision: number,
  changes: (batch: firebase.firestore.WriteBatch) => void,
) {
  const batch = db.batch();
  batch.set(db.doc(`users/${uid}/internal/dataRevision`), revised(revision));
  changes(batch);
  return batch.commit();
}

function seedFixtures(uid = alice) {
  return env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await commit(db, uid, 1, batch => {
      for (const [path, data] of fixtureEntries) {
        batch.set(db.doc(`users/${uid}/${path}`), data());
      }
    });
  });
}

test('SDK bootstrap uses the demo app and routes unauthenticated requests to loopback Rules', async () => {
  const db = getFirestoreEmulator();
  try {
    assert.equal(db.app.options.projectId, firestoreEmulator.projectId);
    assert.strictEqual(getFirestoreEmulator(), db);
    await assertFails(getDocFromServer(sdkDoc(db, `${base}/bills/bill1`)));
  } finally {
    await deleteApp(db.app);
  }
});

const unauthorizedCases = [
  { label: 'unauthenticated', context: () => env.unauthenticatedContext() },
  { label: 'unverified email', context: () => env.authenticatedContext(alice, { email_verified: false }) },
  { label: 'missing email verification claim', context: () => env.authenticatedContext(alice) },
  { label: 'different UID', context: () => env.authenticatedContext(bob, { email_verified: true }) },
];

for (const { label, context } of unauthorizedCases) {
  test(`${label} cannot get, list, create, update or delete another protected document`, async () => {
    await seedFixtures();
    const db = context().firestore();
    for (const [path, data] of fixtureEntries) {
      const existing = db.doc(`${base}/${path}`);
      const group = path.split('/')[0];
      await assertFails(existing.get({ source: 'server' }));
      if (group !== 'settings') {
        await assertFails(db.collection(`${base}/${group}`).get({ source: 'server' }));
        await assertFails(commit(db, alice, 2, batch =>
          batch.set(db.doc(`${base}/${group}/new1`), data())));
      }
      await assertFails(commit(db, alice, 2, batch => batch.update(existing, revised(2))));
      await assertFails(commit(db, alice, 2, batch => batch.delete(existing)));
    }
    await assertFails(db.doc(`${base}/internal/dataRevision`).get({ source: 'server' }));
  });
}

test('verified owner can create, read, update and delete all six groups with a new revision', async () => {
  await assertSucceeds(commit(aliceDb, alice, 1, batch => {
    for (const [path, data] of fixtureEntries) {
      batch.set(aliceDb.doc(`${base}/${path}`), data());
    }
  }));
  for (const [path] of fixtureEntries) {
    const actual = await assertSucceeds(aliceDb.doc(`${base}/${path}`).get({ source: 'server' }));
    assert.equal(actual.data()?.revision, 1);
    const group = path.split('/')[0];
    if (group !== 'settings') {
      const result = await assertSucceeds(aliceDb.collection(`${base}/${group}`).get({ source: 'server' }));
      assert.equal(result.size, 1);
    }
  }

  await assertSucceeds(commit(aliceDb, alice, 2, batch => {
    for (const [path] of fixtureEntries) {
      batch.update(aliceDb.doc(`${base}/${path}`), revised(2));
    }
  }));
  const marker = aliceDb.doc(`${base}/internal/dataRevision`);
  assert.equal((await marker.get({ source: 'server' })).data()?.revision, 2);

  await assertSucceeds(commit(aliceDb, alice, 3, batch => {
    for (const [path] of fixtureEntries) {
      batch.delete(aliceDb.doc(`${base}/${path}`));
    }
  }));
  for (const [path] of fixtureEntries) {
    assert.equal((await aliceDb.doc(`${base}/${path}`).get({ source: 'server' })).exists, false);
  }
  assert.equal((await marker.get({ source: 'server' })).data()?.revision, 3);
});

test('unknown paths, broad queries and client writes under migrations are denied', async () => {
  const paths = ['outside/example', base, `${base}/settings/private`, `${base}/internal/unknown`,
    `${base}/migrations/job`, `${base}/bills/bill1/details/detail1`];
  for (const path of paths) {
    const ref = aliceDb.doc(path);
    await assertFails(ref.get({ source: 'server' }));
    await assertFails(commit(aliceDb, alice, 1, batch => batch.set(ref, metadata())));
  }
  await assertFails(aliceDb.collection('users').get({ source: 'server' }));
  await assertFails(aliceDb.collection(`${base}/settings`).get({ source: 'server' }));
  await assertFails(aliceDb.collectionGroup('bills').get({ source: 'server' }));
});

test('invalid schema is rejected in each group and in nested list members', async () => {
  const invalidCases = [
    ['bills/bad', { ...fixtures['bills/bill1'](), extra: true }],
    ['bills/bad', { ...fixtures['bills/bill1'](), total: -1 }],
    ['bills/bad', { ...fixtures['bills/bill1'](), date: '2026-12-04' }],
    ['bills/bad', { ...fixtures['bills/bill1'](), discountType: 'amount' }],
    ['bills/bad', { ...fixtures['bills/bill1'](), items: [...saleFields().items, { quantity: 0 }] }],
    ['bookings/bad', { ...fixtures['bookings/booking1'](), bookingCreatedAt: date }],
    ['customers/bad', { ...fixtures['customers/customer1'](), name: '  ' }],
    ['customers/bad', { ...fixtures['customers/customer1'](), dob: '2000-19-04' }],
    ['services/bad', {
      ...fixtures['services/service1'](), priceType: 'variable', price: 0,
      variants: [{ id: 'var1', name: 'Hợp lệ', price: 1 }, { id: 'var2', name: 'Sai', price: '100' }],
    }],
    ['categories/bad', { ...fixtures['categories/category1'](), name: 10 }],
    ['settings/shop', { ...fixtures['settings/shop'](), billTheme: 'unsupported' }],
    ['settings/shop', { ...fixtures['settings/shop'](), categoryOrder: ['category1', 'category1'] }],
    ['settings/shop', { ...fixtures['settings/shop'](), categoryOrder: ['category1', 2] }],
  ] as const;
  for (const [path, data] of invalidCases) {
    await assertFails(commit(aliceDb, alice, 1, batch => batch.set(aliceDb.doc(`${base}/${path}`), data)));
  }
  assert.equal((await aliceDb.doc(`${base}/internal/dataRevision`).get({ source: 'server' })).exists, false);
});

test('full supported lists pass and overflow or a malformed final entry fails', async () => {
  const items = Array.from({ length: 6 }, (_, index) => ({ ...saleFields().items[0], id: `line-${index}`, variantName: 'Mẫu' }));
  const variants = Array.from({ length: 6 }, (_, index) => ({ id: `var-${index}`, name: 'Mẫu', price: 10 }));
  const categoryOrder = Array.from({ length: 20 }, (_, index) => `cat-${index}`);
  await assertSucceeds(commit(aliceDb, alice, 1, batch => {
    batch.set(aliceDb.doc(`${base}/bills/max`), { ...fixtures['bills/bill1'](), items, total: 600000 });
  }));
  await assertSucceeds(commit(aliceDb, alice, 2, batch => {
    batch.set(aliceDb.doc(`${base}/services/max`), {
      ...fixtures['services/service1'](), price: 0, priceType: 'variable', variants,
    });
  }));
  await assertSucceeds(commit(aliceDb, alice, 3, batch => {
    batch.set(aliceDb.doc(`${base}/settings/shop`), { ...fixtures['settings/shop'](), categoryOrder });
  }));
  const bill = aliceDb.doc(`${base}/bills/overflow`);
  await assertFails(commit(aliceDb, alice, 4, batch =>
    batch.set(bill, { ...fixtures['bills/bill1'](), items: [...items, items[0]] })));
  await assertFails(commit(aliceDb, alice, 4, batch =>
    batch.set(bill, { ...fixtures['bills/bill1'](), items: [...items.slice(0, -1), { ...items[5], quantity: -1 }] })));
});

test('business writes require advancing the marker and updates validate revisions and immutable fields', async () => {
  const customer = aliceDb.doc(`${base}/customers/customer1`);
  const marker = aliceDb.doc(`${base}/internal/dataRevision`);
  await assertFails(customer.set(fixtures['customers/customer1']()));
  await seedFixtures();
  for (const patch of [
    { ...revised(1), name: 'Phiên cũ' },
    { ...revised(2), name: '' },
    { ...revised(2), createOperationId: 'another-operation' },
    { ...revised(2), createdAtServer: date },
    { ...revised(2), updatedAt: date },
  ]) {
    await assertFails(commit(aliceDb, alice, 2, batch => batch.update(customer, patch)));
  }
  await assertFails(commit(aliceDb, alice, 1, batch => batch.update(customer, revised(2))));
  await assertFails(commit(aliceDb, alice, 3, batch => batch.update(customer, revised(2))));
  await assertFails(commit(aliceDb, alice, 2, batch => batch.delete(marker)));
  assert.equal((await marker.get({ source: 'server' })).data()?.revision, 1);
});

test('same-name customers keep separate identities and historical bills survive profile deletion', async () => {
  const first = aliceDb.doc(`${base}/customers/person1`);
  const second = aliceDb.doc(`${base}/customers/person2`);
  const bill = aliceDb.doc(`${base}/bills/bill1`);
  await seedFixtures(bob);
  await assertFails(commit(aliceDb, alice, 1, batch =>
    batch.set(bill, { ...fixtures['bills/bill1'](), customerId: 'customer1' })));
  await assertSucceeds(commit(aliceDb, alice, 1, batch => {
    batch.set(first, fixtures['customers/customer1']());
    batch.set(second, fixtures['customers/customer1']());
    batch.set(bill, { ...fixtures['bills/bill1'](), customerId: 'person1' });
  }));
  await assertSucceeds(commit(aliceDb, alice, 2, batch => batch.delete(first)));
  const historical = (await bill.get({ source: 'server' })).data();
  assert.equal(historical?.customerId, 'person1');
  assert.equal(historical?.customerName, 'Khách thử');
  assert.equal(historical?.total, 100000);
  assert.equal((await second.get({ source: 'server' })).exists, true);
  await assertSucceeds(commit(aliceDb, alice, 3, batch =>
    batch.update(bill, { ...revised(2), note: 'Ghi chú mới' })));
});

test('converting a booking requires its reserved bill ID, exact snapshot and atomic deletion', async () => {
  await seedFixtures();
  const booking = aliceDb.doc(`${base}/bookings/booking1`);
  const bill = aliceDb.doc(`${base}/bills/booking_booking1`);
  const items = Array.from({ length: 6 }, (_, index) => ({
    ...saleFields().items[0], id: `line-${index}`, variantName: 'Mẫu',
  }));
  const snapshot = {
    items, total: 600000, customerId: 'customer1',
    discountType: 'amount', discountValue: 0, note: 'Lịch thử',
  };
  await assertSucceeds(commit(aliceDb, alice, 2, batch =>
    batch.update(booking, { ...snapshot, ...revised(2) })));
  const converted = {
    ...fixtures['bills/bill1'](), ...snapshot, sourceBookingId: 'booking1', date: Timestamp.now(),
  };
  await assertFails(commit(aliceDb, alice, 3, batch => batch.set(bill, converted)));
  await assertFails(commit(aliceDb, alice, 3, batch => {
    batch.set(aliceDb.doc(`${base}/bills/wrong-id`), converted);
    batch.delete(booking);
  }));
  await assertFails(commit(aliceDb, alice, 3, batch => {
    batch.set(bill, { ...converted, total: 123 });
    batch.delete(booking);
  }));
  assert.equal((await booking.get({ source: 'server' })).exists, true);

  await assertSucceeds(commit(aliceDb, alice, 3, batch => {
    batch.set(bill, converted);
    batch.delete(booking);
  }));
  assert.equal((await booking.get({ source: 'server' })).exists, false);
  assert.equal((await bill.get({ source: 'server' })).data()?.sourceBookingId, 'booking1');
  await assertFails(commit(aliceDb, alice, 4, batch =>
    batch.update(bill, { ...revised(2), sourceBookingId: 'changed' })));
});
