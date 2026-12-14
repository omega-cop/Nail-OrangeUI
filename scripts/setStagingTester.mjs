import { text } from 'node:stream/consumers';

const [action, uid, ...extra] = process.argv.slice(2);
if (!['grant', 'revoke'].includes(action) || !uid?.trim() || uid.length > 128 || extra.length || process.stdin.isTTY) {
  throw new Error('Pipe a Google Cloud access token to: node scripts/setStagingTester.mjs <grant|revoke> <approved-UID>');
}

const accessToken = (await text(process.stdin)).trim();
if (!accessToken || /\s/.test(accessToken)) throw new Error('Missing or invalid Google Cloud access token.');
const project = 'nail--dev';

async function request(method, body) {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:${method}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Firebase DEV accounts:${method} returned HTTP ${response.status}.`);
  return response.json();
}

async function lookup() {
  const { users } = await request('lookup', { localId: [uid] });
  if (users?.length !== 1 || users[0].localId !== uid) throw new Error('The approved UID was not found in Firebase DEV.');
  return users[0];
}

const user = await lookup();
const claims = JSON.parse(user.customAttributes || '{}');
const grant = action === 'grant';
if (grant && (user.emailVerified !== true || user.disabled === true)) {
  throw new Error('The test account must be enabled and have a verified email.');
}

if (grant) claims.stagingTester = true;
else delete claims.stagingTester;

await request('update', { localId: uid, customAttributes: JSON.stringify(claims) });
const updated = JSON.parse((await lookup()).customAttributes || '{}');
if (grant ? updated.stagingTester !== true : Object.hasOwn(updated, 'stagingTester')) {
  throw new Error('Firebase DEV did not confirm the requested claim change.');
}
console.log(grant ? 'Firebase DEV tester access granted.' : 'Firebase DEV tester access removed from newly issued tokens.');
