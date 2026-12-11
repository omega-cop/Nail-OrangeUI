import { readFile, writeFile } from 'node:fs/promises';

const prefix = "rules_version = '2';\n\nservice cloud.firestore {\n  match /databases/{database}/documents {\n";
const suffix = '\n  }\n}';

function documentRules(source: string) {
  const normalized = source.replace(/\r\n/g, '\n').trimEnd();
  if (!normalized.startsWith(prefix) || !normalized.endsWith(suffix)) {
    throw new Error('Unexpected Firestore Rules wrapper; inspect both sources before composing.');
  }
  return normalized.slice(prefix.length, -suffix.length);
}

function requireStagingTester(source: string) {
  const emailCheck = 'request.auth.token.email_verified == true';
  if (source.split(emailCheck).length !== 2) {
    throw new Error('Expected exactly one verified owner predicate per schema.');
  }
  return source.replace(emailCheck, emailCheck + ' && request.auth.token.stagingTester == true');
}

export async function composeFirestoreV2({ devTesters = false } = {}) {
  const read = (file: string) => readFile(new URL('../' + file, import.meta.url), 'utf8');
  const [v1, v2] = await Promise.all([read('firestore.rules'), read('firestore.v2.rules')]);
  const [v1Body, v2Body] = [v1, v2].map(source => {
    const body = documentRules(source);
    return devTesters ? requireStagingTester(body) : body;
  });
  return [prefix + v1Body, v2Body + suffix, ''].join('\n');
}

if (import.meta.main) {
  const [path, mode, ...extra] = process.argv.slice(2);
  if (!path || (mode && mode !== '--dev-testers') || extra.length) {
    throw new Error('Usage: node scripts/composeFirestoreV2.ts <new-output-file> [--dev-testers]');
  }
  await writeFile(path, await composeFirestoreV2({ devTesters: mode === '--dev-testers' }), { flag: 'wx' });
}
