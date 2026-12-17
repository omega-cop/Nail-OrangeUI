import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { appointmentPush, changePreference, kinds, revokeDevice } from './appointments.mjs';
import { bookingReader } from './booking-firestore.mjs';
import worker from './index.mjs';

const epoch = 1_800_000_000;
const reminder24 = kinds[1];
const reminder2 = kinds[2];

function fixture({ tasks } = {}) {
  const sql = new DatabaseSync(':memory:');
  for (const migration of ['0001_push.sql', '0002_appointment_push.sql']) {
    sql.exec(readFileSync(new URL(`./migrations/${migration}`, import.meta.url), 'utf8'));
  }
  const DB = { batch: async statements => {
    sql.exec('BEGIN');
    try {
      for (const statement of statements) await statement.run();
      sql.exec('COMMIT');
    } catch (error) { sql.exec('ROLLBACK'); throw error; }
  }, prepare: statement => ({ bind: (...args) => ({
    run: async () => sql.prepare(statement).run(...args),
    first: async () => sql.prepare(statement).get(...args),
    all: async () => ({ results: sql.prepare(statement).all(...args) }),
  }) }) };
  let now = epoch;
  let status = 201;
  const delivered = [];
  const bookings = new Map();
  const push = appointmentPush({ DB }, {
    clock: () => now,
    tasks,
    reader: uid => ({
      get: async id => bookings.get(`${uid}/${id}`) ?? null,
      services: async () => ['Móng gel'],
      window: async (field, from, to) => ({
        cursor: null, rows: [...bookings.entries()].filter(([key, row]) => {
          const date = field === 'date' ? row.starts : row.updated;
          return key.startsWith(`${uid}/`) && date >= from && date <= to;
        }).map(([, row]) => row),
      }),
    }),
    send: async (_env, device, payload, ttl) => {
      delivered.push({ device: device.endpoint, payload, ttl });
      return new Response(null, { status });
    },
  });
  return {
    DB, push, delivered, time: value => { now = value; }, status: value => { status = value; },
    booking: (uid, id, created, starts) => bookings.set(`${uid}/${id}`, {
      id, created, createdMs: created * 1000 + 500, starts, updated: Math.max(now, created),
      version: `revision-${starts}`, customer: 'Khách giả',
    }),
    drop: (uid, id) => bookings.delete(`${uid}/${id}`),
    async device(uid, id, at = epoch) {
      sql.prepare('INSERT INTO push_device VALUES (?,?,?,?,?,?,?)').run(uid, id, id, 'key', 'key', null, now);
      for (const kind of kinds) await changePreference(DB, uid, id, kind, true, at * 1000);
    },
    jobs: () => sql.prepare('SELECT * FROM booking_push_job ORDER BY due,device_id').all(),
    async drain() { for (const job of await push.due()) await push.deliver(job); },
  };
}

test('first opt-in skips old creations; close bookings only get future reminders', async () => {
  const f = fixture();
  await f.device('a', 'phone');
  f.booking('a', 'old', epoch - 20, epoch + 8000);
  f.booking('a', 'late', epoch + 1, epoch + 300);
  f.booking('a', 'tomorrow', epoch + 2, epoch + 90000);
  f.time(epoch + 2);
  for (const id of ['old', 'late', 'tomorrow']) await f.push.refresh('a', id);
  assert.deepEqual(f.jobs().filter(x => x.booking === 'old').map(x => x.kind), [reminder2]);
  assert.deepEqual(f.jobs().filter(x => x.booking === 'late').map(x => x.kind), [kinds[0]]);
  assert.deepEqual(f.jobs().filter(x => x.booking === 'tomorrow').map(x => x.kind), kinds);
  await f.drain();
  assert.equal(f.delivered.length, 2);
  assert.match(f.delivered[0].payload.body, /Móng gel/);
});

test('reconciles without a client hint, moves unsent jobs, cancels deleted and converted bookings', async () => {
  const f = fixture();
  await f.device('a', 'phone');
  f.booking('a', 'move', epoch + 1, epoch + 90000);
  f.time(epoch + 30);
  await f.push.reconcile('a');
  await f.drain();
  f.booking('a', 'move', epoch + 1, epoch + 100000);
  await f.push.reconcile('a');
  assert.equal(f.jobs().find(x => x.kind === reminder24).due, epoch + 13600);
  assert.equal(f.jobs().find(x => x.kind === kinds[0]).state, 'sent');
  f.drop('a', 'move');
  await f.push.refresh('a', 'move');
  assert.equal(f.jobs().find(x => x.kind === reminder2).state, 'cancelled');

  f.booking('a', 'converted', epoch + 10, epoch + 8000);
  await f.push.refresh('a', 'converted');
  await f.drain();
  f.drop('a', 'converted');
  f.time(epoch + 800);
  await f.drain();
  assert.equal(f.jobs().find(x => x.booking === 'converted' && x.kind === reminder2).state, 'cancelled');
});

test('multiple devices, UID separation, atomic claims, retries and expiry with fake clock', async () => {
  const f = fixture();
  await f.device('a', 'phone');
  await f.device('a', 'tablet');
  await f.device('b', 'other');
  f.booking('a', 'same-id', epoch - 500, epoch + 7300);
  f.booking('b', 'same-id', epoch - 500, epoch + 7400);
  f.time(epoch + 140);
  await f.push.reconcile('a');
  assert.equal(f.jobs().length, 2);
  await changePreference(f.DB, 'a', 'tablet', reminder2, false, (epoch + 140) * 1000);
  const [job] = await f.push.due();
  f.status(503);
  await Promise.all([f.push.deliver(job), f.push.deliver(job)]);
  assert.equal(f.delivered.length, 1);
  assert.equal(f.delivered[0].ttl, 80);
  assert.equal(f.delivered[0].payload.uid, 'a');
  f.time(epoch + 155);
  f.status(201);
  await f.drain();
  await f.push.reconcile('a');
  await f.drain();
  assert.equal(f.delivered.length, 2);
  assert.equal(f.delivered[1].device, 'phone');
  await f.push.refresh('b', 'same-id');
  await revokeDevice(f.DB, 'b', 'other');
  f.time(epoch + 320);
  await f.push.reconcile('b');
  await f.drain();
  assert.equal(f.delivered.length, 2);
  assert.equal((await f.push.due()).length, 0);
});

test('due work is bounded and carries over only within the two-minute window', async () => {
  const f = fixture();
  await f.device('a', 'phone');
  f.time(epoch + 100);
  for (let i = 0; i < 23; i++) {
    const id = `booking-${i}`;
    f.booking('a', id, epoch - 1, epoch + 7300);
    await f.push.refresh('a', id);
  }
  assert.equal((await f.push.due()).length, 20);
  await f.drain();
  assert.equal(f.delivered.length, 20);
  f.time(epoch + 160);
  await f.drain();
  assert.equal(f.delivered.length, 23);
  assert.equal(f.delivered.at(-1).ttl, 60);
  f.time(epoch + 220);
  assert.equal((await f.push.due()).length, 0);
});

test('one Cron tick drains queued and newly discovered reminders and stages the next minute', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: (epoch + 100) * 1000 });
  const f = fixture();
  await f.device('a', 'phone');
  f.time(epoch + 100);
  for (let i = 0; i < 23; i++) {
    const id = `queued-${i}`;
    f.booking('a', id, epoch - 100, epoch + 7300);
    await f.push.refresh('a', id);
  }
  f.booking('a', 'day', epoch - 100, epoch + 86500);
  f.booking('a', 'future', epoch - 100, epoch + 7340);
  f.booking('a', 'discovered', epoch - 100, epoch + 7300);
  const counts = [];
  await worker.scheduled({ cron: '* * * * *' }, { DB: f.DB, FIRESTORE_DEV: {} }, {
    exports: { AppointmentTask: {
      reconcile: uid => {
        counts.push(f.delivered.length);
        f.time(epoch + 101);
        return f.push.reconcile(uid);
      },
      deliver: job => f.push.deliver(job),
    } },
  });
  assert.deepEqual(counts, [16]);
  assert.equal(f.delivered.filter(({ payload }) => payload.type === reminder24).length, 1);
  assert.equal(f.delivered.filter(({ payload }) => payload.type === reminder2).length, 24);
  assert.ok(f.jobs().some(job => job.booking === 'future' && job.state === 'pending'));
});

test('delivery rechecks Firestore after a separate preparation RPC', async () => {
  for (const changed of ['cancelled', 'moved']) {
    let f;
    f = fixture({ tasks: {
      prepareDelivery: async (job, due) => {
        const prepared = await f.push.prepareDelivery(job, due);
        if (changed === 'cancelled') f.drop(job.uid, job.booking);
        else f.booking(job.uid, job.booking, epoch - 1, epoch + 7600);
        return structuredClone(prepared);
      },
    } });
    await f.device('a', 'phone');
    f.booking('a', 'race', epoch - 1, epoch + 7300);
    await f.push.refresh('a', 'race');
    f.time(epoch + 100);
    await f.drain();
    assert.equal(f.delivered.length, 0);
    assert.equal(f.jobs()[0].state, changed === 'cancelled' ? 'cancelled' : 'pending');
    if (changed === 'moved') assert.equal(f.jobs()[0].due, epoch + 400);
  }
});

test('turning a reminder back on before its unchanged due time makes it eligible', async () => {
  const f = fixture();
  await f.device('a', 'phone');
  f.booking('a', 'same-time', epoch - 1, epoch + 7300);
  await f.push.refresh('a', 'same-time');
  await changePreference(f.DB, 'a', 'phone', reminder2, false, (epoch + 10) * 1000);
  await changePreference(f.DB, 'a', 'phone', reminder2, true, (epoch + 20) * 1000);
  f.time(epoch + 100);
  await f.push.reconcile('a');
  await f.drain();
  assert.equal(f.delivered.length, 1);
});

test('Firestore Emulator: narrow workspace reads and denied unprivileged writes', {
  skip: !process.env.NOTI_TEST_FIRESTORE_ORIGIN,
}, async () => {
  const origin = process.env.NOTI_TEST_FIRESTORE_ORIGIN;
  assert.equal(origin, 'http://127.0.0.1:8787');
  const prefix = '/v1/projects/nail--dev/databases/(default)/documents';
  const uid = 'noti-local-a';
  const parent = `${prefix}/users/${uid}/schemaV2/main`;
  const path = `${parent}/bookings/fixture`;
  const date = new Date((epoch + 7400) * 1000).toISOString();
  const fields = { schemaVersion: { integerValue: '2' }, date: { timestampValue: date },
    createdAtServer: { timestampValue: new Date(epoch * 1000).toISOString() },
    updatedAt: { timestampValue: new Date(epoch * 1000).toISOString() },
    versionId: { stringValue: 'version-1' }, customerName: { stringValue: 'Fixture only' } };
  const seed = (target, fields) => fetch(origin + target, { method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  assert.equal((await seed(path, fields)).status, 200);
  assert.equal((await seed(`${parent}/entries/line-1`, {
    version: { stringValue: 'version-1' }, name: { stringValue: 'Gel' }, position: { integerValue: '0' },
  })).status, 200);
  const binding = { fetch: (request, init) => {
    const url = new URL(request);
    assert.equal(url.origin, 'https://firestore.googleapis.com');
    assert.match(url.pathname, /^\/v1\/projects\/nail--dev\/databases\/\(default\)\/documents\/users\/noti-local-[ab]\/schemaV2\/main(?:\/bookings\/|:runQuery)/);
    assert.ok(!init || (init.method === 'POST' && url.pathname.endsWith(':runQuery')));
    return fetch(origin + url.pathname + url.search, { ...init, headers: { ...init?.headers, Authorization: 'Bearer owner' } });
  } };
  const reader = bookingReader(binding, uid);
  assert.equal((await reader.get('fixture')).starts, epoch + 7400);
  assert.equal(await bookingReader(binding, 'noti-local-b').get('fixture'), null);
  assert.equal(await reader.get('../fixture'), null);
  assert.deepEqual(await reader.services('version-1'), ['Gel']);
  assert.equal((await reader.window('date', epoch + 7300, epoch + 7500)).rows.length, 1);
  assert.equal((await reader.window('date', epoch, epoch + 50)).rows.length, 0);
  assert.equal((await reader.window('updatedAt', epoch, epoch + 50)).rows.length, 1);
  const rejected = await fetch(origin + path, { method: 'DELETE' });
  assert.equal(rejected.status, 403);
  await fetch(origin + path, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
  assert.equal(await reader.get('fixture'), null);
});
