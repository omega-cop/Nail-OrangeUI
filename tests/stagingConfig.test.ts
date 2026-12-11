import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getStagingOrigin } from '../lib/firebaseConfig.ts';

const stagingOrigin = 'https://nail-orange-ui-dev.vercel.app';

test('normalizes the fixed HTTPS Staging origin', () => {
  assert.equal(getStagingOrigin(stagingOrigin), stagingOrigin);
  assert.equal(getStagingOrigin(`  ${stagingOrigin}/ `), stagingOrigin);
});

test('rejects missing, malformed or ambiguous Staging origins', () => {
  for (const origin of [
    undefined,
    '',
    'https:nail-orange-ui-dev.vercel.app',
    'http://nail-orange-ui-dev.vercel.app',
    'https://name:password@nail-orange-ui-dev.vercel.app',
    `${stagingOrigin}:3443`,
    `${stagingOrigin}/app`,
    `${stagingOrigin}?env=staging`,
    `${stagingOrigin}#staging`,
    'https://*.vercel.app',
  ]) {
    assert.throws(() => getStagingOrigin(origin), /NAIL_STAGING_ORIGIN/);
  }
});
