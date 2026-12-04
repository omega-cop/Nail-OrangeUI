import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import { setLogLevel } from 'firebase/firestore';
import { firestoreEmulator } from '../../lib/firestore.ts';

const { projectId, host, port } = firestoreEmulator;
const { FieldValue, Timestamp } = firebase.firestore;
const uid = 'schema-owner';
const root = 'users/' + uid;
type Db = firebase.firestore.Firestore;
type Payload = firebase.firestore.DocumentData;
type Kind = 'bill' | 'booking' | 'variants' | 'categoryOrder';

async function loadRules(rules: string) {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, host + ':' + port);
  setLogLevel('silent');
  return initializeTestEnvironment({ projectId, firestore: { host, port, rules } });
}

const readRules = (relative: string) => readFile(new URL(relative, import.meta.url), 'utf8');

function client(env: RulesTestEnvironment, user = uid, verified = true) {
  return env.authenticatedContext(user, { email_verified: verified }).firestore();
}

const time = () => FieldValue.serverTimestamp();
const line = { serviceId: 'service', name: 'Synthetic service', price: 1200, quantity: 2 };

function v1Write(db: Db, target: string, fields: Payload) {
  const batch = db.batch();
  batch.set(db.doc(root + '/internal/dataRevision'), { revision: 1, updatedAt: time() });
  batch.set(db.doc(root + '/' + target), {
    schemaVersion: 1, revision: 1, createOperationId: 'fixture',
    createdAtServer: time(), updatedAt: time(), ...fields,
  });
  return batch.commit();
}

function sale(count: number) {
  return {
    customerName: 'Synthetic customer',
    date: Timestamp.fromDate(new Date('2026-12-04T00:30:00+07:00')),
    items: Array.from({ length: count }, (_, index) => ({ ...line, id: 'line-' + index })),
    total: count * line.price,
  };
}

test('approved v1 Rules accept the four boundaries and reject one extra valid element', async () => {
  const env = await loadRules(await readRules('../../firestore.rules'));
  try {
    const db = client(env);
    const candidates: [string, number, (size: number) => Payload][] = [
      ['bills/sample', 6, sale],
      ['bookings/sample', 6, size => ({ ...sale(size), bookingCreatedAt: time() })],
      ['services/sample', 6, size => ({
        name: 'Synthetic variable service', price: 0, priceType: 'variable', allowQuantity: true,
        variants: Array.from({ length: size }, (_, index) => ({ id: 'variant-' + index, name: 'Synthetic', price: index })),
      })],
      ['settings/shop', 20, size => ({
        shopName: 'Synthetic shop', billTheme: 'default',
        categoryOrder: Array.from({ length: size }, (_, index) => 'category-' + index),
      })],
    ];
    for (const [path, size, fields] of candidates) {
      await env.clearFirestore();
      await assertFails(v1Write(db, path, fields(size + 1)));
      assert.equal((await db.doc(root + '/' + path).get({ source: 'server' })).exists, false);
      assert.equal((await db.doc(root + '/internal/dataRevision').get({ source: 'server' })).exists, false);
      await assertSucceeds(v1Write(db, path, fields(size)));
    }
  } finally {
    await env.cleanup();
  }
});

test('unrolling the complete v1 line validator to 24 hits the expression ceiling', async () => {
  const source = await readRules('../../firestore.rules');
  const firstIndex = source.indexOf('    function validLines(lines) {');
  const lastIndex = source.indexOf('    function validDiscount(', firstIndex);
  assert.ok(firstIndex > 0 && lastIndex > firstIndex);
  const clauses = Array.from({ length: 23 }, (_, index) => {
    const next = index + 1;
    return ' && (size <= ' + next + ' || validLine(lines[' + next + ']))';
  });
  const expanded = source.slice(0, firstIndex)
    + '    function validLines(lines) {\n'
    + '      let size = lines is list ? lines.size() : 0;\n'
    + '      return size >= 1 && size <= 24 && validLine(lines[0])' + clauses.join('\n') + ';\n    }\n'
    + source.slice(lastIndex);
  const env = await loadRules(expanded);
  try {
    await env.clearFirestore();
    const db = client(env);
    await assert.rejects(v1Write(db, 'bills/expanded', sale(24)), {
      code: 'permission-denied',
      message: /maximum of 1000 expressions/i,
    });
  } finally {
    await env.cleanup();
  }
});

const draftRef = (db: Db, id: string) => db.doc(root + '/schemaDrafts/' + id);
const headerRef = (db: Db, kind: Kind, id: string) => db.doc(root + '/schemaRecords/' + kind + '_' + id);

function createDraft(db: Db, draftId: string, kind: Kind, targetId: string, expectedCount: number) {
  return draftRef(db, draftId).set({
    kind, targetId, expectedCount, count: 0, lastId: '', subtotal: 0, sealed: false, updatedAt: time(),
  });
}

function append(db: Db, draftId: string, entryId: string, position: number, fields: Payload, subtotal: number) {
  const batch = db.batch();
  const draft = draftRef(db, draftId);
  batch.set(draft.collection('entries').doc(entryId), { position, ...fields });
  batch.update(draft, { count: position + 1, lastId: entryId, subtotal, updatedAt: time() });
  return batch.commit();
}

function publish(db: Db, draftId: string, kind: Kind, targetId: string, subtotal: number) {
  const batch = db.batch();
  batch.update(draftRef(db, draftId), { sealed: true, updatedAt: time() });
  batch.set(headerRef(db, kind, targetId), { kind, targetId, draftId, subtotal, updatedAt: time() });
  return batch.commit();
}

describe('staged manifests with bounded validation per append', () => {
  let env: RulesTestEnvironment;
  let db: Db;

  before(async () => {
    env = await loadRules(await readRules('./manifest.rules'));
    await env.clearFirestore();
    db = client(env);
  });

  after(async () => env?.cleanup());

  test('publishes 24 bill lines, 16 variants and 40 category references', async () => {
    const sizes = [
      { kind: 'bill', draft: 'bill-draft', target: 'direct', size: 24 },
      { kind: 'variants', draft: 'variants-draft', target: 'variable', size: 16 },
      { kind: 'categoryOrder', draft: 'categories-draft', target: 'shop', size: 40 },
    ] as const;
    for (const { kind, draft, target, size } of sizes) {
      await createDraft(db, draft, kind, target, size);
      let subtotal = 0;
      for (let i = 0; i < size; i++) {
        const entryId = kind + '-' + i;
        let fields: Payload = line;
        if (kind === 'variants') fields = { name: 'Synthetic variant', price: 1500 };
        if (kind === 'categoryOrder') {
          await db.doc(root + '/schemaCategories/' + entryId).set({ name: 'Synthetic category' });
          fields = {};
        }
        subtotal += fields.price ?? 0;
        await append(db, draft, entryId, i, fields, subtotal);
      }
      assert.equal((await headerRef(db, kind, target).get({ source: 'server' })).exists, false);
      await publish(db, draft, kind, target, subtotal);
      const header = (await headerRef(db, kind, target).get({ source: 'server' })).data();
      assert.equal(header?.subtotal, subtotal);
      assert.equal(header?.draftId, draft);
      const rows = await draftRef(db, draft).collection('entries').orderBy('position').get({ source: 'server' });
      assert.equal(rows.size, size);
      assert.deepEqual(rows.docs.map(row => row.get('position')), Array.from({ length: size }, (_, i) => i));
    }
  });

  test('rejects unverified or wrong UID, partial publish, duplicate rows, malformed late rows and forged totals', async () => {
    const draft = 'validation-draft';
    const target = 'validation';
    const other = client(env, 'other');
    const unverified = client(env, uid, false);
    const guest = env.unauthenticatedContext().firestore();
    for (const actor of [other, unverified, guest]) {
      await assertFails(createDraft(actor, draft, 'bill', target, 2));
    }
    await createDraft(db, draft, 'bill', target, 2);
    await assertFails(publish(db, draft, 'bill', target, 0));
    await assertFails(db.doc(root + '/schemaRecords/bill_validation').set({
      kind: 'bill', targetId: target, draftId: draft, subtotal: 0, updatedAt: time(),
    }));
    await assertFails(append(other, draft, 'first', 0, line, line.price));
    await append(db, draft, 'first', 0, line, line.price);
    for (const actor of [other, unverified, guest]) {
      await assertFails(draftRef(actor, draft).get({ source: 'server' }));
      await assertFails(draftRef(actor, draft).collection('entries').get({ source: 'server' }));
    }
    await assertFails(append(db, draft, 'first', 1, line, 2 * line.price));
    await assertFails(append(db, draft, 'broken', 1, { ...line, quantity: 0 }, 2 * line.price));
    await assertFails(append(db, draft, 'bad-total', 1, line, 0));
    assert.equal((await draftRef(db, draft).get({ source: 'server' })).get('count'), 1);
    assert.equal((await draftRef(db, draft).collection('entries').get({ source: 'server' })).size, 1);
    await append(db, draft, 'second', 1, line, 2 * line.price);
    await assertFails(publish(db, draft, 'bill', target, 0));
    await publish(db, draft, 'bill', target, 2 * line.price);
    await assertFails(append(db, draft, 'late', 2, line, 3 * line.price));
    await assertFails(draftRef(db, draft).collection('entries').doc('first').update({ price: 0 }));
    await assertFails(draftRef(db, draft).collection('entries').doc('first').delete());
  });

  test('converts a 24-line booking by reusing its snapshot in the same commit as deleting the source', async () => {
    await createDraft(db, 'booking-draft', 'booking', 'scheduled', 24);
    for (let i = 0; i < 24; i++) {
      await append(db, 'booking-draft', 'line-' + i, i, line, (i + 1) * line.price);
    }
    await publish(db, 'booking-draft', 'booking', 'scheduled', 24 * line.price);
    const target = 'booking_scheduled';
    const source = headerRef(db, 'booking', 'scheduled');
    const destination = headerRef(db, 'bill', target);
    const header = {
      kind: 'bill', targetId: target, sourceBookingId: 'scheduled', draftId: 'booking-draft',
      subtotal: 24 * line.price, updatedAt: time(),
    };
    await assertFails(destination.set(header));
    await assertFails(source.delete());
    const wrong = db.batch();
    wrong.set(destination, { ...header, draftId: 'different-draft' });
    wrong.delete(source);
    await assertFails(wrong.commit());
    assert.equal((await source.get({ source: 'server' })).exists, true);
    const convert = db.batch();
    convert.set(destination, header);
    convert.delete(source);
    await convert.commit();
    assert.equal((await source.get({ source: 'server' })).exists, false);
    assert.equal((await destination.get({ source: 'server' })).get('draftId'), 'booking-draft');
    await assertFails(destination.set(header));
    assert.equal((await draftRef(db, 'booking-draft').collection('entries').get({ source: 'server' })).size, 24);
  });
});
