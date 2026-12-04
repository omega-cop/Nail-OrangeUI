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

export async function composeFirestoreV2() {
  const read = (file: string) => readFile(new URL('../' + file, import.meta.url), 'utf8');
  const [v1, v2] = await Promise.all([read('firestore.rules'), read('firestore.v2.rules')]);
  return [prefix + documentRules(v1), documentRules(v2) + suffix, ''].join('\n');
}

if (import.meta.main) {
  const path = process.argv[2];
  if (!path) throw new Error('Provide a path for the review-only output file.');
  await writeFile(path, await composeFirestoreV2(), { flag: 'wx' });
}
