import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { text } from 'node:stream/consumers';
import { Timestamp } from 'firebase/firestore';
import { businessDate } from '../lib/data/businessDates.ts';
import { encode, validateId } from '../lib/data/firestoreCodec.ts';
import { demoPrefix, makeStagingDemo } from './stagingDemoData.ts';

const project = 'nail--dev';
const database = `projects/${project}/databases/(default)`;
const endpoint = `https://firestore.googleapis.com/v1/${database}/documents`;
const journal = `internal/${demoPrefix}`;
const marker = 'internal/dataRevision';
const serverTimes = new Set(['createdAtServer', 'updatedAt']);
type Value = { stringValue: string } | { integerValue: string } | { booleanValue: boolean } | { timestampValue: string };
type Fields = Record<string, Value>;
type Doc = { name: string; fields?: Fields; updateTime: string };
type RecordToSeed = { path: string; fields: Record<string, string | number | boolean | Timestamp>; times?: string[] };
type Write =
  | { update: { name: string; fields: Fields }; currentDocument: { exists: false } | { updateTime: string };
      updateTransforms?: { fieldPath: string; setToServerValue: 'REQUEST_TIME' }[] }
  | { delete: string; currentDocument: { updateTime: string } };

function encodeFields(fields: RecordToSeed['fields']): Fields {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => {
    if (value instanceof Timestamp) return [key, { timestampValue: value.toDate().toISOString() }];
    if (typeof value === 'number') {
      assert.ok(Number.isSafeInteger(value));
      return [key, { integerValue: String(value) }];
    }
    return [key, typeof value === 'boolean' ? { booleanValue: value } : { stringValue: value }];
  }));
}

function slices<T>(rows: readonly T[], size: number) {
  const batches: T[][] = [];
  for (let index = 0; index < rows.length; index += size) batches.push(rows.slice(index, index + size));
  return batches;
}

function createPlan(day: string) {
  const data = makeStagingDemo(day);
  const supporting: RecordToSeed[] = [];
  const headers: RecordToSeed[] = [];
  function stage(group: string, target: string, version: string, rows: RecordToSeed['fields'][]) {
    const category = group === 'categories';
    const sales = group === 'bills' || group === 'bookings';
    supporting.push({
      path: `versions/${version}`,
      fields: { group, target, expected: rows.length, count: rows.length, last: rows.at(-1)?.key ?? '',
        subtotal: sales ? rows.reduce((sum, row) => sum + Number(row.price), 0) : 0,
        state: 'sealed', base: '', mode: category ? 'order' : '', subject: category ? 'catalog' : '' },
      times: ['updatedAt'],
    });
    rows.forEach((row, position) => supporting.push({ path: `entries/${version}:${row.key}`, fields: { ...row, version, position } }));
  }
  function header(group: string, key: string, operation: string, fields: RecordToSeed['fields']) {
    headers.push({ path: `${group}/${key}`, fields: {
      ...fields, schemaVersion: 2, revision: 1, createOperationId: operation, lastOperationId: operation,
    }, times: ['createdAtServer', 'updatedAt'] });
  }
  const categoryVersion = `${demoPrefix}-catalog`;
  stage('categories', 'catalog', categoryVersion, data.categories.map(({ id: key, name }) => ({ key, name })));
  header('categories', 'catalog', categoryVersion, { versionId: categoryVersion });
  for (const customer of data.customers) header('customers', customer.id, customer.id, encode.customers(customer));
  for (const service of data.services) {
    const { variants, ...fields } = encode.services(service);
    stage('services', service.id, service.id, (variants ?? []).map(({ id: key, name, price }) => ({ key, name, price })));
    header('services', service.id, service.id, { ...fields, versionId: service.id });
  }
  for (const [group, sales] of [['bills', data.bills], ['bookings', data.bookings]] as const) {
    for (const sale of sales) {
      const { items, ...fields } = encode[group](sale);
      stage(group, sale.id, sale.id, items.map(({ id: key, ...row }) => ({ ...row, key })));
      const bookingTime: RecordToSeed['fields'] = 'createdAt' in sale && typeof sale.createdAt === 'string'
        ? { bookingCreatedAt: Timestamp.fromDate(new Date(sale.createdAt)) } : {};
      header(group, sale.id, sale.id, { ...fields, ...bookingTime, versionId: sale.id });
    }
  }
  const all = [...headers, ...supporting];
  assert.equal(new Set(all.map(row => row.path)).size, all.length);
  for (const row of all) encodeFields(row.fields);
  return { ...data, headers, supporting, counts: {
    categories: data.categories.length, services: data.services.length, customers: data.customers.length,
    bookings: data.bookings.length, bills: data.bills.length,
  } };
}

function comparableFields(fields: Fields) {
  return Object.fromEntries(Object.entries(fields).filter(([key]) => !serverTimes.has(key)).map(([key, value]) =>
    [key, 'timestampValue' in value ? { timestampValue: new Date(value.timestampValue).toISOString() } : value]));
}

async function main() {
  const [action, parameter, ...extra] = process.argv.slice(2);
  assert.ok(['plan', 'seed', 'verify', 'check-clean', 'clean'].includes(action ?? '') && !extra.length,
    'Usage: node scripts/seedStagingDemo.ts <plan [YYYY-MM-DD]|seed UID|verify UID|check-clean UID|clean UID>');
  const today = businessDate(new Date().toISOString());
  if (action === 'plan') {
    const plan = createPlan(parameter ?? today);
    console.log(JSON.stringify({ counts: plan.counts, ...plan.summary }));
    return;
  }
  validateId(parameter, 'Tester UID');
  assert.ok(!process.stdin.isTTY, 'Pipe a Google Cloud access token on stdin.');
  const accessToken = (await text(process.stdin)).trim();
  assert.ok(accessToken && !/\s/.test(accessToken), 'Missing or invalid Google Cloud access token.');
  const scope = `users/${parameter}/schemaV2/main`;
  const fullname = (path: string) => `${database}/documents/${scope}/${path}`;
  const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };

  async function request<T>(url: string, body: unknown): Promise<T> {
    const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(45_000) });
    if (!response.ok) {
      const error = await response.json().catch(() => ({})) as { error?: { status?: string } };
      throw new Error(`Firebase DEV request failed (HTTP ${response.status}, ${error.error?.status ?? 'unknown'}). Recheck before retrying.`);
    }
    return response.json() as Promise<T>;
  }

  const auth = await request<{ users?: { localId: string; emailVerified: boolean; disabled?: boolean; customAttributes?: string }[] }>(
    `https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`, { localId: [parameter] });
  const tester = auth.users?.find(user => user.localId === parameter);
  assert.ok(tester?.emailVerified && !tester.disabled && JSON.parse(tester.customAttributes ?? '{}').stagingTester === true,
    'The exact UID must be an enabled and verified DEV staging tester.');

  async function read(paths: string[]) {
    const result = new Map<string, Doc>();
    for (const batch of slices(paths, 200)) {
      const rows = await request<({ found: Doc } | { missing: string })[]>(endpoint + ':batchGet', { documents: batch.map(fullname) });
      assert.equal(rows.length, batch.length, 'Incomplete batch read from DEV.');
      for (const row of rows) {
        if ('found' in row) result.set(row.found.name.slice(fullname('').length), row.found);
      }
    }
    return result;
  }

  async function commit(writes: Write[]) {
    assert.ok(writes.length > 0 && writes.length <= 400);
    const result = await request<{ writeResults: unknown[] }>(endpoint + ':commit', { writes });
    assert.equal(result.writeResults.length, writes.length, 'Incomplete write confirmation from DEV.');
  }

  function put(row: RecordToSeed, prior?: Doc): Write {
    return {
      update: { name: fullname(row.path), fields: encodeFields(row.fields) },
      currentDocument: prior ? { updateTime: prior.updateTime } : { exists: false },
      ...(row.times && { updateTransforms: row.times.map(fieldPath => ({ fieldPath, setToServerValue: 'REQUEST_TIME' as const })) }),
    };
  }

  const drop = (doc: Doc): Write => ({ delete: doc.name, currentDocument: { updateTime: doc.updateTime } });
  const field = (doc: Doc | undefined, key: string) => doc?.fields?.[key];
  const str = (doc: Doc | undefined, key: string) => {
    const value = field(doc, key);
    return value && 'stringValue' in value ? value.stringValue : undefined;
  };
  const state = (day: string, phase: string, current?: Doc) => put({ path: journal, fields: { day, phase }, times: ['updatedAt'] }, current);
  function advance(doc?: Doc) {
    const revision = field(doc, 'revision');
    const previous = doc && revision && 'integerValue' in revision ? Number(revision.integerValue) : 0;
    assert.ok(!doc || (previous > 0 && Number.isSafeInteger(previous) && Object.keys(doc.fields ?? {}).length === 2
      && doc.fields?.updatedAt && 'timestampValue' in doc.fields.updatedAt), 'Invalid workspace revision marker.');
    return put({ path: marker, fields: { revision: previous + 1 }, times: ['updatedAt'] }, doc);
  }

  const metadata = await read([journal, marker]);
  const seed = metadata.get(journal);
  const day = seed ? str(seed, 'day') : today;
  const phase = str(seed, 'phase');
  assert.ok(day && (!seed || ['staging', 'published', 'cleaning'].includes(phase ?? '')), 'Unexpected demo seed journal.');
  const plan = createPlan(day);
  const expected = [...plan.headers, ...plan.supporting];
  const lookup = () => read(expected.map(row => row.path));
  let records = await lookup();
  const known = new Set(expected.map(row => fullname(row.path)));
  const log = (message: string) => console.log(JSON.stringify({ status: message, counts: plan.counts, ...plan.summary }));

  function checkOwnership() {
    for (const row of expected) {
      const existing = records.get(row.path);
      if (!existing) continue;
      const validFields = isDeepStrictEqual(comparableFields(existing.fields ?? {}), comparableFields(encodeFields(row.fields)));
      const validTimes = Object.keys(existing.fields ?? {}).filter(key => serverTimes.has(key)).length === (row.times?.length ?? 0)
        && (row.times ?? []).every(key => {
          const value = field(existing, key);
          return value && 'timestampValue' in value;
        });
      if (!validFields || !validTimes) {
        throw new Error(`Demo ID conflict or edited record in ${row.path.split('/')[0]}. No conflicting data was overwritten or deleted.`);
      }
    }
  }

  if (!seed && (action === 'clean' || action === 'check-clean')) {
    console.log('No demo journal. No records deleted.');
    return;
  }
  if (!seed && action === 'verify') throw new Error('No published demo was found for this UID.');
  if (!seed && records.size > 0) throw new Error('Demo ID or shared catalog already exists. No records written.');
  checkOwnership();

  if (action === 'verify' || (action === 'seed' && phase === 'published')) {
    assert.ok(phase === 'published' && records.size === expected.length, 'Demo dataset is incomplete or was edited.');
    log('verified');
    return;
  }

  if (action === 'seed') {
    assert.notEqual(phase, 'cleaning', 'Finish cleanup before reseeding.');
    assert.ok(plan.headers.every(row => !records.has(row.path)), 'A header already exists before publication.');
    if (!seed) await commit([state(day, 'staging')]);
    const current = (await read([journal])).get(journal);
    assert.ok(current && str(current, 'phase') === 'staging', 'Seed journal no longer permits staging.');
    for (const batch of slices(plan.supporting.filter(row => !records.has(row.path)), 300)) {
      // Guard each batch against simultaneous cleanup or another writer of this seed.
      const latest = (await read([journal])).get(journal);
      assert.ok(latest && str(latest, 'day') === day && str(latest, 'phase') === 'staging');
      await commit([...batch.map(row => put(row)), state(day, 'staging', latest)]);
    }
    const fresh = await read([journal, marker]);
    const pending = fresh.get(journal);
    assert.ok(pending && str(pending, 'phase') === 'staging');
    records = await lookup();
    checkOwnership();
    assert.ok(plan.supporting.every(row => records.has(row.path)), 'Demo snapshots are incomplete.');
    await commit([...plan.headers.map(row => put(row)), advance(fresh.get(marker)), state(day, 'published', pending)]);
    records = await lookup();
    checkOwnership();
    assert.equal(records.size, expected.length, 'Published demo records did not verify.');
    log('seeded and verified');
    return;
  }

  if (phase !== 'cleaning') {
    // Refuse cleanup when another record links to demo customers, categories or services.
    async function verifyReferences(collectionId: string, fieldPath: string, ids: string[]) {
      for (const group of slices(ids, 30)) {
        const rows = await request<{ document?: { name: string } }[]>(`${endpoint}/${scope}:runQuery`, { structuredQuery: {
          select: { fields: [{ fieldPath: '__name__' }] }, from: [{ collectionId }],
          where: { fieldFilter: { field: { fieldPath }, op: 'IN', value: { arrayValue: { values: group.map(stringValue => ({ stringValue })) } } } },
        } });
        assert.ok(rows.every(row => !row.document || known.has(row.document.name)),
          'Another record references demo data. No demo records were deleted.');
      }
    }
    const customers = plan.customers.map(row => row.id);
    await Promise.all([
      verifyReferences('bills', 'customerId', customers), verifyReferences('bookings', 'customerId', customers),
      verifyReferences('services', 'categoryId', plan.categories.map(row => row.id)),
      verifyReferences('entries', 'serviceId', plan.services.map(row => row.id)),
    ]);
    const matched = plan.headers.flatMap(row => records.get(row.path) ?? []);
    assert.ok(seed);
    if (action === 'check-clean') {
      console.log(`Cleanup preflight passed. ${matched.length} demo headers available for cleanup. No records deleted.`);
      return;
    }
    await commit([...matched.map(drop), ...(matched.length ? [advance(metadata.get(marker))] : []), state(day, 'cleaning', seed)]);
  }
  if (action === 'check-clean') {
    console.log('Cleanup is in progress. The remaining demo snapshots passed ownership checks. No records deleted.');
    return;
  }
  for (const batch of slices(plan.supporting.flatMap(row => records.get(row.path) ?? []), 300)) {
    const latest = (await read([journal])).get(journal);
    assert.ok(latest && str(latest, 'day') === day && str(latest, 'phase') === 'cleaning');
    await commit([...batch.map(drop), state(day, 'cleaning', latest)]);
  }
  assert.equal((await lookup()).size, 0, 'Some demo records are still present.');
  const remaining = (await read([journal])).get(journal);
  assert.ok(remaining && str(remaining, 'phase') === 'cleaning', 'Cleanup journal changed.');
  await commit([drop(remaining)]);
  console.log('Demo dataset removed from Firebase DEV.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Unexpected DEV seed error.');
  process.exitCode = 1;
});
