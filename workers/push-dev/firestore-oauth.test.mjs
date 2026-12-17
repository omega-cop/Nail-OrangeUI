import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { firestoreBinding } from './firestore-oauth.mjs';

test('Firestore OAuth reuses valid access and refreshes near expiry or after a 401', async t => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048,
    privateKeyEncoding: { format: 'pem', type: 'pkcs8' }, publicKeyEncoding: { format: 'pem', type: 'spki' } });
  const credential = JSON.stringify({ project_id: 'nail--dev', private_key: privateKey, private_key_id: 'fixture',
    client_email: 'nail-push-worker-dev@nail--dev.iam.gserviceaccount.com' });
  const binding = firestoreBinding({ FIRESTORE_DEV_SERVICE_ACCOUNT: credential });
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  let exchanges = 0;
  let readStatus = 200;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      assert.equal(options.body.get('assertion').split('.').length, 3);
      return Response.json({ access_token: `fixture-${++exchanges}`, expires_in: 3600 });
    }
    assert.equal(options.headers.get('Authorization'), `Bearer fixture-${exchanges}`);
    return new Response(null, { status: readStatus });
  });
  const url = 'https://firestore.googleapis.com/v1/projects/nail--dev/databases/(default)/documents/users/fixture';
  await binding.fetch(url);
  await binding.fetch(url);
  assert.equal(exchanges, 1);
  t.mock.timers.tick(3_541_000);
  await binding.fetch(url);
  assert.equal(exchanges, 2);
  readStatus = 401;
  await binding.fetch(url);
  readStatus = 200;
  await binding.fetch(url);
  assert.equal(exchanges, 3);
  await assert.rejects(binding.fetch(url.replace('nail--dev', 'nail--prod')));
});
