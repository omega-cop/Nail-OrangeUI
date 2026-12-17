import assert from 'node:assert/strict';
import { createECDH } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createHandler, verifyDevToken } from './index.mjs';
import { sendPush } from './transport.mjs';

const keypair = await generateKeyPair('RS256');
const jwk = { ...await exportJWK(keypair.publicKey), kid: 'test' };
const keys = createLocalJWKSet({ keys: [jwk] });
const now = () => Math.floor(Date.now() / 1000);
const token = (uid, overrides = {}) => new SignJWT({
  email_verified: true, stagingTester: true, auth_time: now(), ...overrides,
}).setProtectedHeader({ alg: 'RS256', kid: 'test' }).setSubject(uid)
  .setIssuer('https://securetoken.google.com/nail--dev').setAudience(overrides.aud ?? 'nail--dev')
  .setIssuedAt().setExpirationTime(overrides.exp ?? '5m').sign(keypair.privateKey);

function p256() {
  const ecdh = createECDH('prime256v1');
  const publicKey = ecdh.generateKeys().toString('base64url');
  const privateKey = Buffer.alloc(32);
  const key = ecdh.getPrivateKey();
  key.copy(privateKey, 32 - key.length);
  return { publicKey, privateKey: privateKey.toString('base64url') };
}

function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('./migrations/0001_push.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('./migrations/0002_appointment_push.sql', import.meta.url), 'utf8'));
  const DB = { batch: statements => Promise.all(statements.map(statement => statement.run())),
    prepare: sql => ({ bind: (...args) => ({
    first: async () => sqlite.prepare(sql).get(...args),
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => ({ meta: sqlite.prepare(sql).run(...args) }),
  }) }) };
  const vapid = p256();
  const env = { APP_ORIGIN: 'https://nail--dev.web.app', DB, VAPID_SUBJECT: 'mailto:test@example.com',
    VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey };
  const sent = [];
  let providerStatus = 201;
  const handler = createHandler({
    verify: value => verifyDevToken(value, keys),
    send: async (url, options) => { sent.push({ url, options }); return new Response(null, { status: providerStatus }); },
  });
  const device = '11111111-1111-4111-8111-111111111111';
  const request = (method, bearer, data, suffix = '', origin = env.APP_ORIGIN) => handler(new Request(
    `https://worker.example/v1/devices/${device}${suffix}`, {
      method, headers: { Origin: origin, Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
    },
  ), env);
  const subscription = { endpoint: 'https://web.push.apple.com/fake-endpoint', expirationTime: null,
    keys: { p256dh: p256().publicKey, auth: Buffer.alloc(16, 9).toString('base64url') } };
  return { handler, env, request, subscription, sent, sqlite, provider: status => { providerStatus = status; } };
}

test('Web Push reuses provider authorization and encrypts each message independently', async () => {
  const { env, subscription } = fixture();
  const headers = [];
  const bodies = [];
  const send = async (_url, options) => {
    headers.push(options.headers);
    bodies.push(options.body);
    return new Response(null, { status: 201 });
  };
  const device = { endpoint: subscription.endpoint, ...subscription.keys };
  await sendPush(env, device, { type: 'test' }, 7, 'test', send);
  await sendPush(env, device, { type: 'test' }, 7, 'test', send);
  await sendPush(env, { ...device, endpoint: 'https://updates.push.services.mozilla.com/fixture' },
    { type: 'test' }, 7, 'test', send);
  assert.equal(headers[0].authorization, headers[1].authorization);
  assert.notEqual(headers[0].authorization, headers[2].authorization);
  assert.equal(headers[0].ttl, '7');
  assert.notDeepEqual(bodies[0], bodies[1]);
  await assert.rejects(sendPush(env, device, {}, 7, 'test', send, now()));
  assert.equal(headers.length, 3);
});

test('DEV origin, verified email, staging claim and Firebase signature are mandatory', async () => {
  const { request } = fixture();
  assert.equal((await request('GET', await token('a'))).status, 200);
  assert.equal((await request('GET', await token('a'), undefined, '', 'https://nail--prod.web.app')).status, 403);
  assert.equal((await request('GET', await token('a', { email_verified: false }))).status, 403);
  assert.equal((await request('GET', await token('a', { stagingTester: false }))).status, 403);
  assert.equal((await request('GET', await token('a', { aud: 'nail--prod' }))).status, 401);
  assert.equal((await request('GET', await token('a', { exp: now() - 1 }))).status, 401);
  assert.equal((await request('GET', 'fake')).status, 401);
});

test('subscription conflicts, UID isolation, encrypted test delivery and provider expiry', async () => {
  const { request, subscription, sent, sqlite, provider } = fixture();
  const a = await token('a');
  const b = await token('b');
  assert.equal((await request('PUT', a, { ...subscription, endpoint: 'https://localhost/fake' })).status, 400);
  assert.equal((await request('PUT', a, subscription)).status, 200);
  assert.equal((await request('PUT', b, subscription)).status, 409);
  assert.equal((await (await request('GET', b)).json()).endpointDigest, null);
  assert.equal((await request('POST', b, undefined, '/test')).status, 404);
  assert.equal((await request('DELETE', b)).status, 200);

  const responses = await Promise.all([request('POST', a, undefined, '/test'), request('POST', a, undefined, '/test')]);
  assert.deepEqual(responses.map(response => response.status).sort(), [202, 429]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, subscription.endpoint);
  const headers = new Headers(sent[0].options.headers);
  assert.match(headers.get('authorization'), /^vapid t=.+,\s*k=/);
  assert.equal(headers.get('content-encoding'), 'aes128gcm');
  assert.equal(headers.get('ttl'), '60');
  assert.equal(sent[0].options.redirect, 'error');
  assert.ok(sent[0].options.body.byteLength > 100);

  sqlite.exec('UPDATE push_test_limit SET last_sent = 0');
  provider(410);
  assert.equal((await request('POST', a, undefined, '/test')).status, 410);
  assert.equal((await (await request('GET', a)).json()).endpointDigest, null);
  assert.equal((await request('PUT', a, subscription)).status, 200);
  assert.equal((await request('DELETE', a)).status, 200);
  assert.equal((await request('POST', a, undefined, '/test')).status, 404);
});

test('booking hint takes only the submitted ID and UID from the verified token', async () => {
  const { handler, env, sqlite } = fixture();
  env.FIRESTORE_DEV = {};
  sqlite.exec("INSERT INTO booking_push_preferences VALUES ('actual-owner','fixture','BOOKING_CREATED',0)");
  const calls = [];
  let background;
  const ctx = {
    exports: { AppointmentTask: { refresh: (...args) => calls.push(args), deliver: () => assert.fail('Unexpected job') } },
    waitUntil: task => { background = task; },
  };
  const sign = await token('actual-owner');
  const response = await handler(new Request('https://worker.example/v1/bookings/sync', {
    method: 'POST', headers: { Origin: env.APP_ORIGIN, Authorization: `Bearer ${sign}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: 'other-owner', booking: 'booking-1', customerName: 'Untrusted' }),
  }), env, ctx);
  assert.equal(response.status, 202);
  await background;
  assert.deepEqual(calls, [['actual-owner', 'booking-1']]);
});
