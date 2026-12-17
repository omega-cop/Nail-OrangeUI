import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { getProdFirebaseOptions, PROD_APP_ID, PROD_ORIGIN, PROD_PROJECT_ID, PROD_PROJECT_NUMBER, requireProdOrigin } from '../lib/firebaseConfig.ts';

const env = {
  NAIL_PROD_PROJECT_ID: PROD_PROJECT_ID,
  NAIL_PROD_AUTH_DOMAIN: 'nail--prod.firebaseapp.com',
  NAIL_PROD_MESSAGING_SENDER_ID: PROD_PROJECT_NUMBER,
  NAIL_PROD_APP_ID: PROD_APP_ID,
  NAIL_PROD_API_KEY: 'fixture-web-key',
  NAIL_PROD_STORAGE_BUCKET: ' ',
};

test('Production requires the pinned project and Web App and permits an empty Storage bucket', () => {
  const options = getProdFirebaseOptions(env);
  assert.equal(options.appId, PROD_APP_ID);
  assert.equal('storageBucket' in options, false);
  for (const [key, value] of Object.entries(env)) {
    if (!value.trim()) continue;
    assert.throws(() => getProdFirebaseOptions({ ...env, [key]: '' }), new RegExp(key));
  }
  assert.throws(() => getProdFirebaseOptions({ ...env, NAIL_PROD_PROJECT_ID: 'nail--dev' }), /PROJECT_ID/);
  assert.throws(() => getProdFirebaseOptions({ ...env, NAIL_PROD_MESSAGING_SENDER_ID: '335177231823' }), /SENDER_ID/);
  assert.throws(() => getProdFirebaseOptions({ ...env, NAIL_PROD_APP_ID: `1:${PROD_PROJECT_NUMBER}:web:other` }), /APP_ID/);
  assert.throws(() => getProdFirebaseOptions({ ...env, NAIL_PROD_STORAGE_BUCKET: 'nail--prod.firebasestorage.app' }), /storageBucket/);
});

test('Production origins fail closed and Firebase bootstrap config is independent of Hosting', () => {
  assert.doesNotThrow(() => requireProdOrigin(PROD_ORIGIN));
  for (const origin of ['https://nail--dev.web.app', 'https://nail--prod.firebaseapp.com', 'http://localhost:3000']) {
    assert.throws(() => requireProdOrigin(origin));
  }
  const config = (file: string) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));
  const guard = 'scripts/requireProdProject.ts';
  const hook = `node ${guard}`;
  assert.deepEqual(config('firebase.firestore-prod-bootstrap.json'), { firestore: { database: '(default)', rules: 'firestore.prod-deny-all.rules', predeploy: hook } });
  const hosting = config('firebase.hosting-prod.json').hosting;
  assert.equal(hosting.site, PROD_PROJECT_ID);
  assert.equal(hosting.predeploy, 'node scripts/hosting-release.mjs predeploy prod');
  assert.deepEqual(config('firestore.prod.indexes.json').indexes, config('firestore.indexes.json').indexes);
  for (const project of ['', 'nail--dev', 'demo-nail-orangeui', PROD_PROJECT_ID]) {
    const result = spawnSync(process.execPath, [guard], { env: { ...process.env, GCLOUD_PROJECT: project } });
    assert.equal(result.status, project === PROD_PROJECT_ID ? 0 : 1);
  }
});
