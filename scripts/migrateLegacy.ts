import { readFile, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { isAbsolute, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { applicationDefault, deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp, type DocumentData } from 'firebase-admin/firestore';
import { validateId } from '../lib/data/firestoreCodec.ts';
import { PROD_ACCESS_CLAIM, PROD_PROJECT_ID } from '../lib/firebaseConfig.ts';
import { firestoreEmulator } from '../lib/firestore.ts';
import { planLegacyMigration } from './legacyMigrationPlan.ts';

type Plan = ReturnType<typeof planLegacyMigration>;
const journalPath = 'internal/legacyMigration';
const batchSize = 200;
const format = 1;
const approval = 'approved-sha256';

export function checkMigrationEnvironment(projectId: string, env: NodeJS.ProcessEnv) {
  const hosts = [env.FIREBASE_AUTH_EMULATOR_HOST, env.FIRESTORE_EMULATOR_HOST];
  if (projectId === firestoreEmulator.projectId && hosts.every(host => /^127\.0\.0\.1:[1-9]\d{0,4}$/.test(host ?? ''))) return;
  if (projectId === PROD_PROJECT_ID && hosts.every(host => !host)
    && [env.GCLOUD_PROJECT, env.GOOGLE_CLOUD_PROJECT].every(value => !value || value === PROD_PROJECT_ID)) return;
  throw new Error('Specify the exact Production project or the demo project with both loopback emulators.');
}

function checkTargetIdentity(uid: string, email: string) {
  validateId(uid, 'UID');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('A valid target email is required.');
}

async function verifyAccount(auth: Auth, uid: string, email: string) {
  const normalize = (value?: string) => value?.toLowerCase();
  const [user, lookup] = await Promise.all([auth.getUser(uid), auth.getUserByEmail(email)]);
  if (user.uid !== uid || lookup.uid !== uid || user.disabled || !user.emailVerified || normalize(user.email) !== normalize(email)
    || !user.providerData.some(provider => provider.providerId === 'google.com' && normalize(provider.email) === normalize(email))) {
    throw new Error('UID and email must identify the same enabled, verified Google account in the target project.');
  }
  if (user.customClaims?.[PROD_ACCESS_CLAIM] === true) throw new Error('Migration requires the target account to stay closed to workspace access.');
}

export function migrationApproval(project: string, uid: string, email: string, fingerprint: string) {
  return createHash('sha256').update(JSON.stringify([project, uid, email.toLowerCase(), fingerprint])).digest('hex');
}

export async function migrateLegacyData(auth: Auth, target: { uid: string; email: string }, plan: Plan, approvedDigest?: string) {
  const { uid, email } = target;
  const project = auth.app.options.projectId ?? '';
  checkMigrationEnvironment(project, process.env);
  checkTargetIdentity(uid, email);
  const approvalDigest = migrationApproval(project, uid, email, plan.fingerprint);
  if (approvedDigest !== undefined && approvedDigest !== approvalDigest) throw new Error('Approved SHA-256 does not match the backup and target account.');
  await verifyAccount(auth, uid, email);
  const db = getFirestore(auth.app);
  if (db.databaseId !== '(default)') throw new Error('The migration requires the default database.');

  const user = db.collection('users').doc(uid);
  const schema = user.collection('schemaV2');
  const scope = schema.doc('main');
  const journal = scope.collection('internal').doc('legacyMigration');
  const ref = (path: string) => db.doc(`${scope.path}/${path}`);
  const planned = new Map(plan.documents.map((row, index) => [row.path, { row, index }]));

  async function inspect() {
    const [root, main, scopes, userGroups, subgroups, state] = await Promise.all([
      user.get(), scope.get(), schema.listDocuments(), user.listCollections(), scope.listCollections(), journal.get(),
    ]);
    if (root.exists || main.exists || scopes.some(item => item.id !== 'main') || userGroups.some(group => group.id !== 'schemaV2')) {
      throw new Error('Target contains a workspace or data outside the migration schema.');
    }
    const progress = state.data();
    const offset = progress?.offset ?? 0;
    if (!Number.isInteger(offset) || offset < 0 || offset > plan.documents.length || (state.exists
      && (progress?.format !== format || progress.fingerprint !== plan.fingerprint || offset === 0))) {
      throw new Error('Target contains a conflicting migration checkpoint.');
    }
    const found = new Map<string, DocumentData>();
    const snapshots = await Promise.all(subgroups.map(group => group.get()));
    for (const snapshot of snapshots) {
      for (const item of snapshot.docs) {
        const path = `${item.ref.parent.id}/${item.id}`;
        if (path === journalPath) continue;
        const expected = planned.get(path);
        if (!expected || expected.index >= offset) throw new Error('Target contains unexpected business data.');
        const fields = item.data();
        for (const key of expected.row.serverTimes ?? []) {
          if (!(fields[key] instanceof Timestamp)) throw new Error('Target contains invalid migration timestamps.');
          delete fields[key];
        }
        if (!isDeepStrictEqual(fields, expected.row.fields)) throw new Error('Existing data disagrees with the backup.');
        found.set(path, fields);
      }
    }
    if (found.size !== offset) throw new Error('Target is missing records from the migration checkpoint.');
    return { offset, found };
  }

  const start = await inspect();
  if (approvedDigest === undefined) return { status: 'dry-run', approvalDigest, existingDocuments: start.offset };

  for (let offset = start.offset; offset < plan.documents.length; offset += batchSize) {
    const rows = plan.documents.slice(offset, offset + batchSize);
    await verifyAccount(auth, uid, email);
    await db.runTransaction(async transaction => {
      const checkpoint = (await transaction.get(journal)).data();
      if (offset === 0 ? checkpoint !== undefined
        : checkpoint?.format !== format || checkpoint.fingerprint !== plan.fingerprint || checkpoint.offset !== offset) {
        throw new Error('Another migration changed the checkpoint. Run a new dry-run.');
      }
      for (const row of rows) {
        const timestamps = Object.fromEntries((row.serverTimes ?? []).map(key => [key, FieldValue.serverTimestamp()]));
        transaction.create(ref(row.path), { ...row.fields, ...timestamps });
      }
      transaction.set(journal, { format, fingerprint: plan.fingerprint, offset: offset + rows.length,
        updatedAt: FieldValue.serverTimestamp() });
    });
  }

  const { found, offset } = await inspect();
  const counts = { ...plan.counts };
  for (const group of ['bills', 'bookings', 'customers', 'services', 'settings'] as const) {
    counts[group] = [...found.keys()].filter(path => path.startsWith(`${group}/`)).length;
  }
  const categoryVersion = found.get('categories/catalog')?.versionId;
  counts.categories = [...found.values()].filter(data => data.version === categoryVersion && categoryVersion !== undefined).length;
  const revenue = plan.documents.filter(row => row.path.startsWith('bills/'))
    .reduce((sum, row) => sum + Number(found.get(row.path)?.total), 0);
  if (offset !== plan.documents.length || !isDeepStrictEqual(counts, plan.counts) || revenue !== plan.revenue) {
    throw new Error('Migration verification failed.');
  }
  return { status: start.offset === offset ? 'already-imported' : 'imported', counts, revenue };
}

async function main() {
  const { values } = parseArgs({ options: {
    project: { type: 'string' }, email: { type: 'string' }, uid: { type: 'string' }, file: { type: 'string' },
    apply: { type: 'boolean' }, [approval]: { type: 'string' },
  } });
  const { project, email, uid, file, apply } = values;
  const approvedDigest = values[approval];
  if (!project || !email || !uid || !file || (apply === true) !== (approvedDigest !== undefined)) {
    throw new Error('Use --project PROJECT --email EMAIL --uid UID --file PATH [--apply --approved-sha256 DIGEST]. Dry-run is the default.');
  }
  checkMigrationEnvironment(project, process.env);
  checkTargetIdentity(uid, email);
  const backup = await realpath(file).catch(() => { throw new Error('Cannot find the backup file.'); });
  const repository = await realpath(fileURLToPath(new URL('../', import.meta.url)));
  const fromRepository = relative(repository, backup);
  if (!isAbsolute(fromRepository) && fromRepository !== '..' && !fromRepository.startsWith(`..${sep}`)) {
    throw new Error('Keep backup JSON outside the repository.');
  }
  const plan = planLegacyMigration(await readFile(backup).catch(() => { throw new Error('Cannot read the backup file.'); }));
  const app = initializeApp({ projectId: project, ...(project === PROD_PROJECT_ID && { credential: applicationDefault() }) });
  try {
    const result = await migrateLegacyData(getAuth(app), { uid, email }, plan, approvedDigest);
    console.log(JSON.stringify({ project, database: '(default)', fingerprint: plan.fingerprint,
      expectedCounts: plan.counts, originalCategoryCount: plan.originalCategoryCount, saleLineCount: plan.saleLineCount,
      normalizations: plan.normalizations, expectedRevenue: plan.revenue, billDays: plan.billDays, ...result }));
  } finally {
    await deleteApp(app);
  }
}

if (import.meta.main) {
  main().catch(error => {
    const message = error instanceof Error && !('code' in error) ? error.message : 'Firebase or filesystem operation failed. Check credentials and rerun dry-run.';
    console.error(message);
    process.exitCode = 1;
  });
}
