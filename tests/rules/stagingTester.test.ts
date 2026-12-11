import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { composeFirestoreV2 } from '../../scripts/composeFirestoreV2.ts';

let env: RulesTestEnvironment;
const tester = 'staging-fixture';
const paths = [
  (uid: string) => `users/${uid}/customers/staging-fixture`,
  (uid: string) => `users/${uid}/schemaV2/main/internal/dataRevision`,
];

before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host ?? '', /^127\.0\.0\.1:\d+$/, 'Use a dedicated loopback Firestore Emulator.');
  env = await initializeTestEnvironment({
    projectId: 'demo-nail-staging-testers',
    firestore: { rules: await composeFirestoreV2({ devTesters: true }) },
  });
});

after(async () => {
  await env?.cleanup();
});

for (const [index, path] of paths.entries()) {
  test(`DEV v${index + 1} requires the boolean claim, verified email and matching UID`, async () => {
    const verified = { email_verified: true };
    const approved = env.authenticatedContext(tester, { ...verified, stagingTester: true }).firestore();
    const denied = [
      env.unauthenticatedContext(),
      env.authenticatedContext(tester, verified),
      env.authenticatedContext(tester, { ...verified, stagingTester: false }),
      env.authenticatedContext(tester, { ...verified, stagingTester: 'true' }),
      env.authenticatedContext(tester, { email_verified: false, stagingTester: true }),
      env.authenticatedContext('other-fixture', { ...verified, stagingTester: true }),
    ];
    const ref = (db: typeof approved) => db.doc(path(tester));
    await ref(approved).get({ source: 'server' });
    await Promise.all(denied.map(context => {
      const doc = ref(context.firestore());
      return Promise.all([
        assert.rejects(doc.get({ source: 'server' }), { code: 'permission-denied' }),
        assert.rejects(doc.set({ invalid: true }), { code: 'permission-denied' }),
      ]);
    }));
    await assert.rejects(ref(approved).set({ invalid: true }), { code: 'permission-denied' });
  });
}
