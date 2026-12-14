import { readFile, writeFile } from 'node:fs/promises';
import { PROD_ACCESS_CLAIM } from '../lib/firebaseConfig.ts';

const prefix = "rules_version = '2';\n\nservice cloud.firestore {\n  match /databases/{database}/documents {\n";
const suffix = '\n  }\n}';

function documentRules(source: string) {
  const normalized = source.replace(/\r\n/g, '\n').trimEnd();
  if (!normalized.startsWith(prefix) || !normalized.endsWith(suffix)) {
    throw new Error('Unexpected Firestore Rules wrapper; inspect both sources before composing.');
  }
  return normalized.slice(prefix.length, -suffix.length);
}

function requireAccessClaim(source: string, claim: string) {
  const emailCheck = 'request.auth.token.email_verified == true';
  if (source.split(emailCheck).length !== 2) {
    throw new Error('Expected exactly one verified owner predicate per schema.');
  }
  return source.replace(emailCheck, `${emailCheck} && request.auth.token.${claim} == true`);
}

export async function composeFirestoreV2({ devTesters = false, prodUsers = false } = {}) {
  const read = (file: string) => readFile(new URL('../' + file, import.meta.url), 'utf8');
  if (prodUsers) {
    if (devTesters) throw new Error('Choose exactly one access policy.');
    return prefix + requireAccessClaim(documentRules(await read('firestore.v2.rules')), PROD_ACCESS_CLAIM) + suffix + '\n';
  }
  const [v1, v2] = await Promise.all([read('firestore.rules'), read('firestore.v2.rules')]);
  const [v1Body, v2Body] = [v1, v2].map(source => {
    const body = documentRules(source);
    return devTesters ? requireAccessClaim(body, 'stagingTester') : body;
  });
  return [prefix + v1Body, v2Body + suffix, ''].join('\n');
}

if (import.meta.main) {
  const [path, mode, ...extra] = process.argv.slice(2);
  if (!path || (mode && mode !== '--dev-testers' && mode !== '--prod-users') || extra.length) {
    throw new Error('Usage: node scripts/composeFirestoreV2.ts <new-output-file> [--dev-testers|--prod-users]');
  }
  await writeFile(path, await composeFirestoreV2({ devTesters: mode === '--dev-testers', prodUsers: mode === '--prod-users' }), { flag: 'wx' });
}
