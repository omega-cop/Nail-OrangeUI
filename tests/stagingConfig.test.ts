import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getStagingOrigin } from '../lib/firebaseConfig.ts';

const stagingOrigin = 'https://nail--dev.web.app';

test('normalizes the fixed HTTPS Staging origin', () => {
  assert.equal(getStagingOrigin(stagingOrigin), stagingOrigin);
  assert.equal(getStagingOrigin(`  ${stagingOrigin}/ `), stagingOrigin);
});

test('rejects missing, malformed or ambiguous Staging origins', () => {
  for (const origin of [
    undefined,
    '',
    'https:nail--dev.web.app',
    'http://nail--dev.web.app',
    'https://name:password@nail--dev.web.app',
    `${stagingOrigin}:3443`,
    `${stagingOrigin}/app`,
    `${stagingOrigin}?env=staging`,
    `${stagingOrigin}#staging`,
    'https://*.vercel.app',
  ]) {
    assert.throws(() => getStagingOrigin(origin), /NAIL_STAGING_ORIGIN/);
  }
});
