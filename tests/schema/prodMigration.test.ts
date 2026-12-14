import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, serverTimestamp, terminate } from 'firebase/firestore';
import { openV2Repository } from '../../lib/data/firestoreRepositoryV2.ts';
import { customerRevenueKey, revenueByBusinessDay } from '../../lib/data/revenue.ts';
import { encode } from '../../lib/data/firestoreCodec.ts';
import { PROD_ACCESS_CLAIM } from '../../lib/firebaseConfig.ts';
import { composeFirestoreV2 } from '../../scripts/composeFirestoreV2.ts';
import { planLegacyMigration } from '../../scripts/legacyMigrationPlan.ts';
import { checkMigrationEnvironment, migrateLegacyData, migrationApproval } from '../../scripts/migrateLegacy.ts';
import { makeStagingDemo } from '../../scripts/stagingDemoData.ts';
import type { Bill, Booking } from '../../types.ts';

const project = 'demo-nail-orangeui';
const name = 'prod-migration-test';
const data = makeStagingDemo('2026-12-14');
const { summary, ...groups } = data;
const firstBill = data.bills[0];
const missingCategory = { id: 'cat-legacy-missing', name: 'Chưa phân loại' };
const wideServiceIds = data.services.filter(service => service.priceType === 'variable').slice(0, 2).map(service => service.id);
const services = data.services.map((service, index) => ({ ...service,
  ...(index < 8 && { categoryId: missingCategory.id }),
  ...(wideServiceIds.includes(service.id) && { variants: [...service.variants!, ...Array.from({ length: 6 }, (_, n) => ({
    id: `legacy-variant-${n + 3}`, name: `Giá mẫu ${n + 3}`, price: (n + 3) * 10_000,
  }))] }),
}));
const customers = data.customers.map((customer, index) => index < 4 ? { ...customer, dob: '' } : customer);
const { customerId: legacyCustomerId, ...legacyBill } = firstBill;
const { customerId: legacyBookingCustomerId, ...legacyBooking } = data.bookings[0];
const bookings: Booking[] = [legacyBooking, ...data.bookings.slice(1)];
const extraItem = { ...firstBill.items[0], id: 'extra-line', price: 0 };
const bills: Array<Bill & { createdAt?: string }> = [
  { ...legacyBill, createdAt: '2026-12-01T08:00:00.000+07:00', items: [...firstBill.items, extraItem] },
  ...data.bills.slice(1),
];
const source = { ...groups, bills, bookings, services, customers, settings: { shopName: 'Migration fixture', billTheme: 'blue' } };
const plan = planLegacyMigration(Buffer.from(JSON.stringify(source)));
let env: RulesTestEnvironment;
const admin = initializeAdminApp({ projectId: project }, name);
const browser = initializeApp({ projectId: project, apiKey: 'demo-key' }, name);
const auth = getAuth(browser);
const firestore = getFirestore(browser);

before(async () => {
  checkMigrationEnvironment(project, process.env);
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST!.split(':');
  connectFirestoreEmulator(firestore, host, Number(port));
  env = await initializeTestEnvironment({ projectId: project, firestore: { rules: await composeFirestoreV2({ prodUsers: true }) } });
});

after(async () => {
  await env?.cleanup();
  await terminate(firestore);
  await deleteApp(browser);
  await deleteAdminApp(admin);
});

test('migration validates input, confines writes to the verified Google UID, resumes and preserves the v2 export', async () => {
  assert.equal(plan.revenue, summary.all);
  assert.equal(plan.originalCategoryCount, data.categories.length);
  assert.equal(plan.counts.categories, data.categories.length + 1);
  assert.equal(plan.saleLineCount, [...bills, ...bookings].reduce((sum, sale) => sum + sale.items.length, 0));
  assert.deepEqual(plan.normalizations, { omittedEmptyCustomerDob: 4, addedCategories: [{ ...missingCategory, serviceCount: 8 }] });
  assert.equal(source.customers[0].dob, '');
  assert.throws(() => encode.services(services.find(service => service.id === wideServiceIds[0])!), /Biến thể/);
  assert.throws(() => planLegacyMigration(Buffer.from(JSON.stringify({ ...source, bills: [...bills, firstBill] }))), /Duplicate ID/);
  assert.throws(() => planLegacyMigration(Buffer.from(JSON.stringify({ ...source, customers: [{ id: 'x', name: 'X', dob: '2026-02-30' }] }))), /customers\[0\]/);
  assert.throws(() => planLegacyMigration(Buffer.from('not-json')), /^Error: Invalid backup JSON\.$/);
  const email = 'approved-migration@example.test';
  const credential = GoogleAuthProvider.credential(JSON.stringify({ sub: 'migration-google-test', email, email_verified: true }));
  const { user } = await signInWithCredential(auth, credential);
  const uid = user.uid;
  const target = { uid, email };
  const authAdmin = getAdminAuth(admin);
  const owner = getAdminFirestore(admin).doc(`users/${uid}/schemaV2/main`);
  const approval = migrationApproval(project, uid, email, plan.fingerprint);
  const dryRun = await migrateLegacyData(authAdmin, target, plan);
  assert.deepEqual(dryRun, { status: 'dry-run', approvalDigest: approval, existingDocuments: 0 });
  await assert.rejects(migrateLegacyData(authAdmin, { uid, email: 'wrong@example.test' }, plan));
  await assert.rejects(migrateLegacyData(authAdmin, target, plan, plan.fingerprint), /backup and target account/);
  assert.equal((await owner.listCollections()).length, 0);

  const conflict = owner.collection('bills').doc('unrelated');
  await conflict.create({ total: 1 });
  await assert.rejects(migrateLegacyData(authAdmin, target, plan, approval), /unexpected business data/);
  await conflict.delete();

  const savedBatch = getAdminFirestore(admin).batch();
  for (const row of plan.documents.slice(0, 200)) {
    savedBatch.create(getAdminFirestore(admin).doc(`${owner.path}/${row.path}`), { ...row.fields,
      ...Object.fromEntries((row.serverTimes ?? []).map(key => [key, FieldValue.serverTimestamp()])) });
  }
  savedBatch.create(owner.collection('internal').doc('legacyMigration'), { format: 1, fingerprint: plan.fingerprint, offset: 200 });
  await savedBatch.commit();
  assert.deepEqual(await migrateLegacyData(authAdmin, target, plan, approval), { status: 'imported', counts: plan.counts, revenue: plan.revenue });
  assert.deepEqual(await migrateLegacyData(authAdmin, target, plan, approval), { status: 'already-imported', counts: plan.counts, revenue: plan.revenue });
  assert.equal((await owner.collection('migrationHistory').doc(firstBill.id).get()).get('createdAt').toDate().toISOString(), '2026-12-01T01:00:00.000Z');

  const marker = (ctx: ReturnType<RulesTestEnvironment['unauthenticatedContext']>) => ctx.firestore().doc(`${owner.path}/internal/dataRevision`);
  for (const ctx of [env.unauthenticatedContext(),
    env.authenticatedContext(uid, { email_verified: true, stagingTester: true }),
    env.authenticatedContext(uid, { email_verified: true, [PROD_ACCESS_CLAIM]: 'true' }),
    env.authenticatedContext(uid, { email_verified: false, [PROD_ACCESS_CLAIM]: true }),
    env.authenticatedContext('other-user', { email_verified: true, [PROD_ACCESS_CLAIM]: true })]) {
    const ref = marker(ctx);
    await assert.rejects(ref.get({ source: 'server' }), { code: 'permission-denied' });
    await assert.rejects(ref.set({ revision: 2, updatedAt: serverTimestamp() }), { code: 'permission-denied' });
  }
  await getAdminAuth(admin).setCustomUserClaims(uid, { [PROD_ACCESS_CLAIM]: true });
  await user.getIdToken(true);
  const repo = await openV2Repository(firestore, auth);
  try {
    const result = await repo.exportSnapshot();
    assert.deepEqual(result.categories, [...data.categories, missingCategory]);
    assert.deepEqual(result.settings, source.settings);
    const ordered = <T extends { id: string }>(docs: T[]) => [...docs].sort((a, b) => a.id.localeCompare(b.id));
    const normalized = <T>(value: T) => JSON.parse(JSON.stringify(value));
    assert.deepEqual(normalized(ordered(result.customers)), normalized(ordered(customers.map(row => ({
      ...row, dob: row.dob === '' ? undefined : row.dob,
    })))));
    assert.deepEqual(normalized(ordered(result.services)), normalized(ordered(services)));
    assert.deepEqual(normalized(ordered(result.bookings)), normalized(ordered(bookings.map(({ customerId, ...row }) => ({
      ...row, date: new Date(row.date).toISOString(), createdAt: new Date(row.createdAt!).toISOString(),
    })))));
    assert.deepEqual(normalized(ordered(result.bills)), normalized(ordered(bills.map(row => {
      const { createdAt, customerId, ...bill } = row;
      return { ...bill, date: new Date(bill.date).toISOString() };
    }))));
    const workspace = await repo.workspace();
    for (const group of ['bills', 'bookings'] as const) {
      const history = await repo.salesHistory({ group }, 1);
      const values = (rows: Array<{ id: string; customerId?: string; customerName: string }>) => ordered(rows.map(row => ({
        id: row.id, customerId: row.customerId, customerName: row.customerName,
      })));
      assert.deepEqual(values(history.rows.map(row => row.data)), values(source[group]));
    }
    const billHeaders = workspace.bills.map(row => row.data);
    const importedFreeTextBill = billHeaders.find(bill => bill.id === firstBill.id)!;
    assert.equal(customerRevenueKey(importedFreeTextBill, true), `name:${legacyBill.customerName.trim().toLowerCase()}`);
    assert.equal([...revenueByBusinessDay(billHeaders).values()].reduce((sum, total) => sum + total, 0), summary.all);

    for (const [index, id] of wideServiceIds.entries()) {
      const imported = await repo.readOne('services', id);
      assert.ok(imported);
      const { id: serviceId, variants, ...draft } = imported.data;
      assert.equal(variants?.length, 8);
      const changed = variants!.map((variant, position) => position === 7 ? { ...variant, name: 'Giá mẫu đã sửa' } : variant);
      await repo.saveService(serviceId, { ...draft, variants: changed }, imported.version, `legacy-service-edit-${index}`);
      assert.deepEqual((await repo.readOne('services', serviceId))?.data.variants, changed);
    }
  } finally { repo.close(); }
  await assert.rejects(migrateLegacyData(authAdmin, target, plan, approval), /requires the target account to stay closed/);
});
