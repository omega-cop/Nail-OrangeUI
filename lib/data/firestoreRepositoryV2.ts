import { convertedBillId } from './bookingConversion.ts';
import { beforeAuthStateChanged, onIdTokenChanged, type Auth, type User } from 'firebase/auth';
import {
  Timestamp, collection, doc, documentId, getDocFromServer, getDocsFromServer, onSnapshot, query, where, runTransaction,
  serverTimestamp, orderBy, limit, startAfter, type DocumentData, type Firestore, type Transaction,
  type QueryDocumentSnapshot, type DocumentSnapshot, type Query, type QueryConstraint, type DocumentReference,
} from 'firebase/firestore';
import type { Bill, Booking, Customer, PredefinedService, PriceVariant, ServiceCategory, ServiceItem } from '../../types.ts';
import { getDevFirestore, getProdFirestore } from '../firestore.ts';
import { PROD_ACCESS_CLAIM, PROD_PROJECT_ID } from '../firebaseConfig.ts';
import { businessDateBounds, parseInstant } from './businessDates.ts';
import type { CustomerProfile } from './customerAcquisition.ts';
import { encode, requireData, sameFields, validateDraftKeys, validateId, validateNewTotal } from './firestoreCodec.ts';
import { RepositoryError, type BusinessDateRange, type BusinessSnapshot, type Draft } from './repository.ts';
import { SharedReads, type ReadObserver } from './sharedReads.ts';
import { salesScopeKey } from './salesRanges.ts';

type Group = 'bills' | 'bookings' | 'services' | 'customers' | 'settings' | 'categories';
type GroupWithEntries = 'bills' | 'bookings' | 'services' | 'categories';
export type SaleGroup = 'bills' | 'bookings';
type Mode = 'add' | 'remove' | 'rename' | 'order';
type Fields = Record<string, unknown>;
type Entry = Fields & { key: string };
type Stage = { group: GroupWithEntries; target: string; rows: Entry[]; base?: string; mode?: Mode; subject?: string };
export interface Revision { revision: number; createOperationId: string; snapshotId?: string }
export interface WriteAttempt {
  // Workspace revision observed before the first possible business commit.
  publicationBase?: number;
  sourceVersion?: string;
  conversionReplay?: boolean;
}
export type BillSummary = Omit<Bill, 'items'>;
export type BookingSummary = Omit<Booking, 'items'>;
export interface Shop { shopName: string; billTheme: string }
export interface RecordHeader<T> { data: T; version: Revision; versionId?: string }
export type SaleHeader = RecordHeader<BillSummary | BookingSummary>;
export type SalesScope = { group: SaleGroup; dates?: BusinessDateRange };
declare const cursorBrand: unique symbol;
export type SalesCursor = { readonly [cursorBrand]: true };
export type SalesPage = { rows: SaleHeader[]; next: SalesCursor | null; revision: number };
export interface Workspace {
  bills: RecordHeader<BillSummary>[];
  bookings: RecordHeader<BookingSummary>[];
  customers: RecordHeader<CustomerProfile>[];
  services: RecordHeader<PredefinedService>[];
  categories: RecordHeader<ServiceCategory[]> | null;
  settings: RecordHeader<Shop> | null;
}
type WorkspaceRows = {
  bills: RecordHeader<BillSummary>;
  bookings: RecordHeader<BookingSummary>;
  customers: RecordHeader<Customer>;
  services: RecordHeader<PredefinedService>;
  categories: RecordHeader<ServiceCategory[]>;
  settings: RecordHeader<Shop>;
};
type WorkspaceRecord<G extends Group> = WorkspaceRows[G];

const saleGroups = new Set<Group>(['bills', 'bookings']);
const timeoutMs = 90_000;
const clean = (data: Fields): Fields => Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
const gone = () => new RepositoryError('session-ended', 'Phiên dữ liệu đã kết thúc.');
const conflict = () => new RepositoryError('conflict', 'Bản ghi đã thay đổi. Hãy tải lại và đối chiếu bản nhập.');
const offline = (possible = false) => possible
  ? new RepositoryError('outcome-unknown', 'Chưa xác nhận được kết quả. Hãy thử lại cùng bản nhập.')
  : new RepositoryError('unavailable', 'Chưa kết nối được Firestore.');
const sdkCode = (error: unknown) => (error as { code?: string } | null)?.code;
function normalize(error: unknown, possible: boolean) {
  if (error instanceof RepositoryError) return possible && error.code === 'unavailable' ? offline(true) : error;
  switch (sdkCode(error)) {
    case 'permission-denied': return new RepositoryError('permission-denied', 'Firestore từ chối thao tác.', error);
    case 'aborted': return conflict();
    case 'unauthenticated': return new RepositoryError('unauthenticated', 'Cần đăng nhập lại.', error);
    case 'unavailable':
    case 'cancelled':
    case 'deadline-exceeded': return offline(possible);
    case 'invalid-argument': return new RepositoryError('invalid-data', 'Dữ liệu không phù hợp schema.', error);
    default: return possible ? offline(true) : new RepositoryError('unexpected', 'Không thể hoàn tất thao tác Firestore.', error);
  }
}

function matches(snapshot: DocumentSnapshot, expected: Revision | null) {
  const raw = snapshot.data();
  return expected === null ? !raw : raw?.revision === expected.revision && raw?.createOperationId === expected.createOperationId;
}

function dataOf<T>(snapshot: QueryDocumentSnapshot, data: T): RecordHeader<T> {
  const { versionId, revision, createOperationId } = snapshot.data();
  return { data, version: { revision, createOperationId, snapshotId: versionId }, versionId };
}

function fromSale<T extends BillSummary | BookingSummary>(snapshot: QueryDocumentSnapshot): RecordHeader<T> {
  const { customerName, customerId, date, total, discountType, discountValue, note, bookingCreatedAt } = snapshot.data();
  return dataOf(snapshot, clean({
    id: snapshot.id, customerName, customerId, date: (date as Timestamp).toDate().toISOString(),
    total, discountType, discountValue, note, createdAt: (bookingCreatedAt as Timestamp | undefined)?.toDate().toISOString(),
  }) as unknown as T);
}

interface Operation { check(): void; mayHaveWritten: boolean }

export async function openV2Repository(db: Firestore, auth: Auth): Promise<FirestoreV2Repository> {
  requireData(db.app === auth.app && db.app.options.projectId === 'demo-nail-orangeui',
    'Schema v2 sử dụng Firebase App Emulator loopback.');
  return openVerifiedRepository(db, auth);
}

export async function openDevV2Repository(auth: Auth): Promise<FirestoreV2Repository> {
  requireData(auth.app.options.projectId === 'nail--dev' && auth.emulatorConfig === null,
    'Schema v2 trên Firebase DEV yêu cầu tài khoản của nail--dev.');
  return openVerifiedRepository(getDevFirestore(auth.app), auth);
}

export async function openProdV2Repository(auth: Auth): Promise<FirestoreV2Repository> {
  requireData(auth.app.options.projectId === PROD_PROJECT_ID && auth.emulatorConfig === null,
    'Schema v2 trên Firebase Production yêu cầu tài khoản Production.');
  return openVerifiedRepository(getProdFirestore(auth.app), auth, PROD_ACCESS_CLAIM);
}

async function openVerifiedRepository(db: Firestore, auth: Auth, requiredClaim?: string): Promise<FirestoreV2Repository> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) throw new RepositoryError('unauthenticated', 'Cần đăng nhập.');
  const token = await user.getIdTokenResult();
  if (user !== auth.currentUser) throw gone();
  if (!user.emailVerified || token.claims.email_verified !== true) {
    throw new RepositoryError('unverified-email', 'Cần xác minh email.');
  }
  requireData(!requiredClaim || token.claims[requiredClaim] === true, 'Tài khoản chưa được cấp quyền Production.');
  return new FirestoreV2Repository(db, auth, user, requiredClaim);
}

export class FirestoreV2Repository {
  private readonly db: Firestore;
  private readonly auth: Auth;
  private readonly user: User;
  private readonly abort = new AbortController();
  private readonly stop: (() => void)[];
  private readonly details = new Map<string, ServiceItem[]>();
  private readonly live = new SharedReads();
  private readonly cursors = new WeakMap<SalesCursor, { scope: string; last: QueryDocumentSnapshot; revision: number }>();
  private readonly histories = new Map<string, { revision: number; pending: Promise<SalesPage> }>();
  private readonly catalogCache = new Map<string, DocumentData[]>();
  private readonly metrics = { queries: 0, documents: 0, listenersStarted: 0, serverSnapshots: 0, snapshotDocuments: 0, changedDocuments: 0 };

  constructor(db: Firestore, auth: Auth, user: User, requiredClaim?: string) {
    this.db = db;
    this.auth = auth;
    this.user = user;
    this.stop = [
      beforeAuthStateChanged(auth, next => { if (next !== user) this.close(); }),
      onIdTokenChanged(auth, next => {
        if (next !== user || !next.emailVerified) this.close();
        else void next.getIdTokenResult().then(result => {
          if (result.claims.email_verified !== true || (requiredClaim && result.claims[requiredClaim] !== true)) this.close();
        }, () => { /* The Auth gate handles a temporary refresh failure for the same User. */ });
      }),
    ];
  }

  close() {
    if (this.abort.signal.aborted) return;
    this.abort.abort();
    this.stop.forEach(stop => stop());
    this.live.close();
    this.details.clear();
    this.histories.clear();
    this.catalogCache.clear();
  }

  readMetrics() { return { ...this.metrics, activeListeners: this.live.size }; }
  get isClosed() { return this.abort.signal.aborted; }

  private async readQuery(ref: Query) {
    this.active();
    const snapshot = await getDocsFromServer(ref);
    if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) throw offline();
    this.metrics.queries++;
    this.metrics.documents += snapshot.size;
    return snapshot;
  }

  private async readDocument(ref: DocumentReference) {
    this.active();
    const snapshot = await getDocFromServer(ref);
    if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) throw offline();
    this.metrics.queries++;
    this.metrics.documents += Number(snapshot.exists());
    return snapshot;
  }

  private active() {
    if (this.abort.signal.aborted || this.auth.currentUser !== this.user || !this.user.emailVerified) throw gone();
  }

  private async execute<T>(work: (op: Operation) => Promise<T>, limitMs = timeoutMs) {
    this.active();
    let expired = false;
    const op: Operation = { mayHaveWritten: false, check: () => {
      this.active();
      if (expired) throw offline(op.mayHaveWritten);
    } };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let abort = () => {};
    const interrupt = new Promise<never>((_, reject) => {
      abort = () => reject(gone());
      this.abort.signal.addEventListener('abort', abort, { once: true });
      timer = setTimeout(() => { expired = true; reject(offline(op.mayHaveWritten)); }, limitMs);
    });
    try {
      const result = await Promise.race([work(op), interrupt]);
      op.check();
      return result;
    } catch (error) {
      this.active();
      throw normalize(error, op.mayHaveWritten);
    } finally {
      clearTimeout(timer);
      this.abort.signal.removeEventListener('abort', abort);
    }
  }

  private group(name: Group | 'versions' | 'entries' | 'internal') {
    return collection(this.db, 'users', this.user.uid, 'schemaV2', 'main', name);
  }

  private ref(name: Group | 'versions' | 'internal', id: string) {
    validateId(id);
    return doc(this.group(name), id);
  }

  private entry(version: string, key: string) {
    validateId(key);
    return doc(this.group('entries'), version + ':' + key);
  }

  private marker() { return this.ref('internal', 'dataRevision'); }

  private async checkOnline(op: Operation) {
    const base = await this.readDocument(this.marker());
    op.check();
    return base.data()?.revision ?? 0;
  }

  async confirmConnection() {
    await this.execute(op => this.checkOnline(op), 8_000);
  }

  private async write<T>(op: Operation, action: (tx: Transaction) => Promise<T>) {
    return runTransaction(this.db, async tx => {
      op.check();
      const result = await action(tx);
      op.check();
      op.mayHaveWritten = true;
      return result;
    }, { maxAttempts: 3 });
  }

  private advance(tx: Transaction, current: DocumentSnapshot) {
    tx.set(this.marker(), { revision: (current.data()?.revision ?? 0) + 1, updatedAt: serverTimestamp() });
  }

  private async publish<T>(op: Operation, action: (tx: Transaction, marker: DocumentSnapshot) => Promise<T>) {
    for (let attempt = 0; attempt < 3; attempt++) {
      let observed: number | undefined;
      try {
        return await this.write(op, async tx => {
          const marker = await tx.get(this.marker());
          observed = marker.data()?.revision ?? 0;
          return action(tx, marker);
        });
      } catch (error) {
        if (sdkCode(error) !== 'permission-denied' || observed === undefined) throw error;
        if (await this.checkOnline(op) === observed) throw error;
      }
    }
    throw conflict();
  }

  private async readEntries(versions: string[], op: Operation): Promise<Map<string, DocumentData[]>> {
    const rows = new Map<string, DocumentData[]>();
    const unique = [...new Set(versions)];
    for (let cursor = 0; cursor < unique.length; cursor += 30) {
      const keys = unique.slice(cursor, cursor + 30);
      let previous: QueryDocumentSnapshot | undefined;
      for (;;) {
        const path = query(this.group('entries'), where('version', 'in', keys), orderBy('__name__'),
          ...(previous ? [startAfter(previous)] : []), limit(200));
        const snapshot = await this.readQuery(path);
        op.check();
        for (const item of snapshot.docs) {
          const row = item.data();
          const list = rows.get(row.version) ?? [];
          list.push(row);
          rows.set(row.version, list);
        }
        if (snapshot.size < 200) break;
        previous = snapshot.docs[snapshot.size - 1];
      }
    }
    for (const rowsForVersion of rows.values()) rowsForVersion.sort((a, b) => a.position - b.position);
    return rows;
  }

  private async scan(group: Group, op: Operation) {
    const documents: QueryDocumentSnapshot[] = [];
    let previous: QueryDocumentSnapshot | undefined;
    for (;;) {
      const path = query(this.group(group), orderBy('__name__'), ...(previous ? [startAfter(previous)] : []), limit(200));
      const page = await this.readQuery(path);
      op.check();
      documents.push(...page.docs);
      if (page.size < 200) return documents;
      previous = page.docs[page.size - 1];
    }
  }

  async workspace(select: 'summary' | 'services' | 'export' = 'summary'): Promise<Workspace> {
    return this.execute(async op => {
      const before = await this.checkOnline(op);
      const [bills, bookings, customers, services, category, settings] = await Promise.all([
        this.scan('bills', op), this.scan('bookings', op), this.scan('customers', op), this.scan('services', op),
        this.readDocument(this.ref('categories', 'catalog')), this.readDocument(this.ref('settings', 'shop')),
      ]);
      op.check();
      const versions: string[] = category.exists() ? [category.get('versionId')] : [];
      if (select !== 'summary') versions.push(...services.filter(row => row.get('priceType') === 'variable').map(row => row.get('versionId')));
      const entries = await this.readEntries(versions, op);
      if (await this.checkOnline(op) !== before) throw conflict();
      return {
        bills: bills.map(snapshot => fromSale<BillSummary>(snapshot)).sort((a, b) => b.data.date.localeCompare(a.data.date)),
        bookings: bookings.map(snapshot => fromSale<BookingSummary>(snapshot)).sort((a, b) => a.data.date.localeCompare(b.data.date)),
        customers: customers.map(snapshot => {
          const { name, phone, dob } = snapshot.data();
          return dataOf(snapshot, { id: snapshot.id, name, phone, dob });
        }),
        services: services.map(snapshot => {
          const { name, price, priceType, allowQuantity, categoryId, versionId } = snapshot.data();
          const variants = entries.get(versionId)?.map(({ key, name, price }) => ({ id: key, name, price } as PriceVariant));
          return dataOf(snapshot, { id: snapshot.id, name, price, priceType, allowQuantity, categoryId, variants });
        }),
        categories: category.exists() ? dataOf(category, (entries.get(category.get('versionId')) ?? [])
          .map(row => ({ id: row.key, name: row.name }))) : null,
        settings: settings.exists() ? dataOf(settings, { shopName: settings.get('shopName'), billTheme: settings.get('billTheme') }) : null,
      };
    });
  }

  private saleQuery(scope: SalesScope, size?: number, after?: QueryDocumentSnapshot) {
    const constraints: QueryConstraint[] = [];
    if (scope.dates) {
      const { start, end } = businessDateBounds(scope.dates);
      constraints.push(where('date', '>=', Timestamp.fromDate(start)), where('date', '<', Timestamp.fromDate(end)));
    }
    const direction = scope.group === 'bills' ? 'desc' : 'asc';
    constraints.push(orderBy('date', direction), orderBy(documentId(), direction));
    if (after) constraints.push(startAfter(after));
    if (size) constraints.push(limit(size));
    return query(this.group(scope.group), ...constraints);
  }

  private cursor(scope: SalesScope, last: QueryDocumentSnapshot, revision: number) {
    const cursor = Object.freeze({}) as SalesCursor;
    this.cursors.set(cursor, { scope: salesScopeKey(scope), last, revision });
    return cursor;
  }

  async readSales(scope: SalesScope, size?: number, cursor?: SalesCursor): Promise<SalesPage> {
    return this.execute(async op => {
      const revision = await this.checkOnline(op);
      const anchor = cursor && this.cursors.get(cursor);
      requireData(!cursor || anchor?.scope === salesScopeKey(scope), 'Cursor không thuộc truy vấn hoặc phiên hiện tại.');
      if (anchor && anchor.revision !== revision) throw conflict();
      let last = anchor?.last;
      const docs: QueryDocumentSnapshot[] = [];
      let hasMore = true;
      do {
        const remaining = size === undefined ? 200 : Math.min(200, size - docs.length);
        requireData(Number.isSafeInteger(remaining) && remaining > 0, 'Số dòng truy vấn không hợp lệ.');
        const response = await this.readQuery(this.saleQuery(scope, remaining + 1, last));
        op.check();
        if (response.metadata.fromCache || response.metadata.hasPendingWrites) throw offline();
        const page = response.docs.slice(0, remaining);
        docs.push(...page);
        hasMore = response.size > remaining;
        last = page.at(-1) ?? last;
      } while (hasMore && (size === undefined || docs.length < size));
      if (await this.checkOnline(op) !== revision) throw conflict();
      return { rows: docs.map(row => fromSale(row)), next: hasMore && last ? this.cursor(scope, last, revision) : null, revision };
    });
  }

  salesHistory(scope: SalesScope, revision: number): Promise<SalesPage> {
    this.active();
    const key = salesScopeKey(scope);
    const cached = this.histories.get(key);
    if (cached?.revision === revision) return cached.pending;
    const pending = this.readSales(scope).then(page => {
      if (page.revision < revision) throw conflict();
      if (this.histories.get(key)?.pending === pending) this.histories.set(key, { revision: page.revision, pending });
      return page;
    }).catch(reason => {
      if (this.histories.get(key)?.pending === pending) this.histories.delete(key);
      throw reason;
    });
    if (this.histories.size >= 4) this.histories.delete(this.histories.keys().next().value!);
    this.histories.set(key, { revision, pending });
    return pending;
  }

  private observe<T>(key: string, watch: (receive: (rows: QueryDocumentSnapshot[], cached: boolean, pending: boolean) => void,
    error: (reason: unknown) => void) => () => void, decode: (rows: QueryDocumentSnapshot[]) => T | Promise<T>,
    observer: ReadObserver<T>) {
    // A React effect can still hold the retired repository until the UID change is rendered.
    if (this.isClosed || this.auth.currentUser !== this.user || !this.user.emailVerified) return () => {};
    return this.live.use(key, channel => {
      let stopped = false;
      let decoded: T | undefined;
      let confirmed = new Map<string, string>();
      let generation = 0;
      const stop = watch((rows, cached, pending) => {
        if (stopped || this.abort.signal.aborted || pending) return;
        const seq = ++generation;
        if (cached) { channel.value(decoded as T, 'cache'); return; }
        const next = new Map(rows.map(row => [row.id, JSON.stringify([row.get('revision'), row.get('createOperationId')])]));
        const changes = rows.filter(row => next.get(row.id) !== confirmed.get(row.id)).length;
        this.metrics.serverSnapshots++;
        this.metrics.snapshotDocuments += rows.length;
        this.metrics.changedDocuments += changes;
        if (decoded !== undefined && !changes && confirmed.size === next.size) {
          channel.value(decoded, 'server');
          return;
        }
        void Promise.resolve().then(() => decode(rows)).then(data => {
          if (stopped || this.abort.signal.aborted || seq !== generation) return;
          confirmed = next;
          decoded = data;
          channel.value(data, 'server');
        }).catch(reason => {
          if (!stopped && !this.abort.signal.aborted && seq === generation) channel.error(normalize(reason, false));
        });
      }, reason => channel.error(normalize(reason, false)));
      this.metrics.listenersStarted++;
      return () => { stopped = true; stop(); };
    }, observer);
  }

  private observeQuery<T>(key: string, ref: Query, decode: (rows: QueryDocumentSnapshot[]) => T | Promise<T>, observer: ReadObserver<T>) {
    return this.observe(key, (next, error) => onSnapshot(ref, { includeMetadataChanges: true },
      snapshot => next(snapshot.docs.slice(), snapshot.metadata.fromCache, snapshot.metadata.hasPendingWrites), error), decode, observer);
  }

  private observeDocument<T>(ref: DocumentReference, decode: (rows: QueryDocumentSnapshot[]) => T | Promise<T>, observer: ReadObserver<T>) {
    return this.observe(ref.path, (next, error) => onSnapshot(ref, { includeMetadataChanges: true },
      snapshot => next(snapshot.exists() ? [snapshot] : [], snapshot.metadata.fromCache, snapshot.metadata.hasPendingWrites), error), decode, observer);
  }

  observeSales(scope: SalesScope, size: number | undefined, observer: ReadObserver<{ rows: SaleHeader[]; more: boolean }>) {
    return this.observeQuery(salesScopeKey(scope) + ':' + size, this.saleQuery(scope, size === undefined ? undefined : size + 1),
      rows => ({ rows: rows.slice(0, size ?? rows.length).map(row => fromSale(row)), more: size !== undefined && rows.length > size }), observer);
  }

  observeRevision(observer: ReadObserver<number>) {
    return this.observeDocument(this.marker(), rows => rows[0]?.get('revision') ?? 0, observer);
  }

  observeCustomers(observer: ReadObserver<Workspace['customers']>) {
    return this.observeQuery('customers', this.group('customers'), rows => rows.map(row => {
      const { name, phone, dob, createdAtServer } = row.data();
      return dataOf(row, {
        id: row.id, name, phone, dob,
        createdAt: createdAtServer instanceof Timestamp ? createdAtServer.toDate().toISOString() : undefined,
      });
    }), observer);
  }

  observeSettings(observer: ReadObserver<Workspace['settings']>) {
    return this.observeDocument(this.ref('settings', 'shop'), ([row]) => row
      ? dataOf(row, { shopName: row.get('shopName'), billTheme: row.get('billTheme') }) : null, observer);
  }

  observeServices(observer: ReadObserver<Workspace['services']>) {
    return this.observeQuery('services', this.group('services'), rows => this.execute(async op => {
      const entries = await this.catalogRows(rows.filter(row => row.get('priceType') === 'variable'), op);
      return rows.map(row => {
        const { name, price, priceType, allowQuantity, categoryId, versionId } = row.data();
        const variants = entries.get(versionId)?.map(({ key, name, price }) => ({ id: key, name, price } as PriceVariant));
        return dataOf(row, { id: row.id, name, price, priceType, allowQuantity, categoryId, variants });
      });
    }), observer);
  }

  observeCategories(observer: ReadObserver<Workspace['categories']>) {
    return this.observeDocument(this.ref('categories', 'catalog'), ([row]) => row ? this.execute(async op => {
      const entries = await this.catalogRows([row], op);
      return dataOf(row, (entries.get(row.get('versionId')) ?? []).map(entry => ({ id: entry.key, name: entry.name })));
    }) : null, observer);
  }

  private async catalogRows(rows: QueryDocumentSnapshot[], op: Operation) {
    const versions = rows.map(row => row.get('versionId') as string);
    const result = new Map<string, DocumentData[]>();
    const fresh = await this.readEntries(versions.filter(id => !this.catalogCache.has(id)), op);
    for (const id of versions) {
      const items = this.catalogCache.get(id) ?? fresh.get(id) ?? [];
      result.set(id, items);
      if (this.catalogCache.size >= 100 && !this.catalogCache.has(id)) this.catalogCache.delete(this.catalogCache.keys().next().value!);
      this.catalogCache.set(id, items);
    }
    return result;
  }

  async detail(group: SaleGroup, row: RecordHeader<BillSummary | BookingSummary>): Promise<Bill | Booking> {
    const version = row.versionId!;
    let items = this.details.get(version);
    if (!items) {
      items = await this.execute(async op => {
        const current = await this.readDocument(this.ref(group, row.data.id));
        op.check();
        if (!matches(current, row.version)) throw conflict();
        const data = await this.readEntries([version], op);
        const result = this.saleItems(data.get(version));
        if (!result.length) throw conflict();
        return result;
      });
      if (this.details.size >= 40) this.details.delete(this.details.keys().next().value!);
      this.details.set(version, items);
    }
    this.active();
    return { ...row.data, items: structuredClone(items) };
  }

  async previews(rows: RecordHeader<BillSummary | BookingSummary>[]): Promise<Map<string, ServiceItem[]>> {
    return this.execute(async op => {
      const uncached = rows.filter(row => !this.details.has(row.versionId!));
      const entries = await this.readEntries(uncached.map(row => row.versionId!), op);
      const result = new Map<string, ServiceItem[]>();
      for (const row of rows) {
        const version = row.versionId!;
        const items = this.details.get(version) ?? this.saleItems(entries.get(version));
        if (items.length) {
          if (this.details.size >= 40 && !this.details.has(version)) this.details.delete(this.details.keys().next().value!);
          this.details.set(version, items);
          result.set(row.data.id, structuredClone(items));
        }
      }
      return result;
    });
  }

  async readOne<G extends Group>(group: G, key: string): Promise<WorkspaceRecord<G> | null> {
    return this.execute(async op => {
      const snapshot = await this.readDocument(this.ref(group, key));
      op.check();
      if (!snapshot.exists()) return null;
      const { shopName, billTheme, name, phone, dob, price, priceType, allowQuantity, categoryId, versionId } = snapshot.data();
      if (group === 'bills' || group === 'bookings') return fromSale(snapshot) as WorkspaceRecord<G>;
      const rows = group === 'categories' || (group === 'services' && priceType === 'variable')
        ? (await this.readEntries([versionId], op)).get(versionId) ?? [] : [];
      const values = {
        categories: rows.map(row => ({ id: row.key, name: row.name })),
        customers: { id: key, name, phone, dob },
        services: { id: key, name, price, priceType, allowQuantity, categoryId,
          variants: priceType === 'variable' ? rows.map(row => ({ id: row.key, name: row.name, price: row.price })) : undefined },
        settings: { shopName, billTheme },
      };
      return dataOf(snapshot, values[group as keyof typeof values]) as WorkspaceRecord<G>;
    });
  }

  private saleItems(rows: DocumentData[] | undefined): ServiceItem[] {
    return (rows ?? []).map(({ key, serviceId, name, price, quantity, variantName }) =>
      clean({ id: key, serviceId, name, price, quantity, variantName }) as unknown as ServiceItem);
  }

  private async stageDraft(id: string, stage: Stage, op: Operation) {
    const ref = this.ref('versions', id);
    requireData(new Set(stage.rows.map(row => row.key)).size === stage.rows.length, 'Danh sách chứa ID trùng.');
    const intent = {
      group: stage.group, target: stage.target, expected: stage.rows.length, base: stage.base ?? '',
      mode: stage.mode ?? '', subject: stage.subject ?? '',
    };
    let { count, subtotal } = await this.write(op, async tx => {
      const current = await tx.get(ref);
      op.check();
      const data = current.data();
      if (!data) {
        tx.set(ref, { ...intent, state: 'open', count: 0, subtotal: 0, last: '', updatedAt: serverTimestamp() });
        return { count: 0, subtotal: 0 };
      }
      if (data.state !== 'open' || Object.entries(intent).some(([key, value]) => data[key] !== value)) throw conflict();
      return { count: data.count as number, subtotal: data.subtotal as number };
    });
    if (count) {
      const stored = (await this.readEntries([id], op)).get(id) ?? [];
      if (stored.length !== count || stored.some((record, index) =>
        !sameFields(record, { ...stage.rows[index], version: id, position: index }))) throw conflict();
    }
    // Independent commits bound the Security Rules work per item. A failure leaves a resumable version.
    while (count < stage.rows.length) {
      op.check();
      const position = count;
      const row = stage.rows[position];
      const newSubtotal: number = subtotal + (saleGroups.has(stage.group) ? Number(row.price) : 0);
      await this.write(op, async tx => {
        const manifest = await tx.get(ref);
        const data = manifest.data();
        if (data?.state !== 'open' || data.count !== position) throw conflict();
        tx.set(this.entry(id, row.key), { ...row, version: id, position });
        tx.update(ref, { count: position + 1, subtotal: newSubtotal, last: row.key, updatedAt: serverTimestamp() });
      });
      subtotal = newSubtotal;
      count++;
    }
  }

  private async save(group: Group, key: string, data: Fields, expected: Revision | null, operationId: string,
    attempt: WriteAttempt, stage?: Stage) {
    return this.execute(async op => {
      const recovering = attempt.publicationBase !== undefined;
      const base = await this.checkOnline(op);
      const ref = this.ref(group, key);
      const first = await this.readDocument(ref);
      op.check();
      const confirmed = (snapshot: DocumentSnapshot) => snapshot.get('lastOperationId') === operationId
        || (expected === null && snapshot.get('createOperationId') === operationId);
      const checkExpected = (snapshot: DocumentSnapshot, revision: number) => {
        if (!matches(snapshot, expected)) throw recovering ? offline(true) : conflict();
        // An absent record could have been published and then removed after a lost response.
        if (recovering && expected === null && revision !== attempt.publicationBase) throw offline(true);
      };
      if (confirmed(first)) return;
      if (recovering && stage) {
        const priorStage = await this.readDocument(this.ref('versions', operationId));
        op.check();
        if (priorStage.get('state') === 'sealed' && priorStage.get('group') === group && priorStage.get('target') === key) return;
      }
      checkExpected(first, base);
      if (stage) await this.stageDraft(operationId, stage, op);
      try {
        await this.publish(op, async (tx, marker) => {
          const current = await tx.get(ref);
          if (confirmed(current)) return;
          const revision = marker.data()?.revision ?? 0;
          checkExpected(current, revision);
          const previous = current.data();
          const fields = group === 'bookings'
            ? { ...data, bookingCreatedAt: previous?.bookingCreatedAt ?? serverTimestamp() }
            : group === 'bills' ? clean({ ...data, sourceBookingId: previous?.sourceBookingId }) : data;
          if (stage) tx.update(this.ref('versions', operationId), { state: 'sealed', updatedAt: serverTimestamp() });
          tx.set(ref, {
            ...fields, ...(stage ? { versionId: operationId } : {}), schemaVersion: 2,
            revision: (previous?.revision ?? 0) + 1, lastOperationId: operationId,
            createOperationId: previous?.createOperationId ?? operationId,
            createdAtServer: previous?.createdAtServer ?? serverTimestamp(), updatedAt: serverTimestamp(),
          });
          this.advance(tx, marker);
          op.check();
          attempt.publicationBase ??= revision;
        });
      } catch (error) {
        if (sdkCode(error) !== 'permission-denied') throw error;
        const fresh = await this.readDocument(ref);
        if (confirmed(fresh)) return;
        if (!matches(fresh, expected)) throw attempt.publicationBase !== undefined ? offline(true) : conflict();
        throw error;
      }
    });
  }

  saveSale(group: SaleGroup, id: string, draft: Draft<SaleGroup>, expected: Revision | null, operationId: string, attempt: WriteAttempt = {}) {
    validateDraftKeys(group, draft);
    validateNewTotal({ ...draft, id });
    const { items, date, ...header } = draft;
    const rows = items.map(({ id: key, ...item }) => ({ ...clean(item), key }));
    return this.save(group, id, { ...clean(header), date: Timestamp.fromDate(parseInstant(date)) },
      expected, operationId, attempt, { group, target: id, rows });
  }

  saveService(id: string, draft: Draft<'services'>, expected: Revision | null, operationId: string, attempt: WriteAttempt = {}) {
    validateDraftKeys('services', draft);
    const { variants = [], priceType = 'fixed', allowQuantity = false, ...data } = draft;
    const rows = variants.map(({ id: key, ...variant }) => ({ ...clean(variant), key }));
    return this.save('services', id, { ...clean(data), priceType, allowQuantity },
      expected, operationId, attempt, { group: 'services', target: id, rows });
  }

  saveCustomer(id: string, draft: Draft<'customers'>, expected: Revision | null, operationId: string, attempt: WriteAttempt = {}) {
    validateDraftKeys('customers', draft);
    return this.save('customers', id, encode.customers({ id, ...draft }), expected, operationId, attempt);
  }

  saveSettings(shop: Shop, expected: Revision | null, operationId: string, attempt: WriteAttempt = {}) {
    return this.save('settings', 'shop', clean({ ...shop }), expected, operationId, attempt);
  }

  saveCategories(categories: ServiceCategory[], prior: Workspace['categories'], mode: Mode, subject: string, operationId: string, attempt: WriteAttempt = {}) {
    return this.save('categories', 'catalog', {}, prior?.version ?? null, operationId, attempt, {
      group: 'categories', target: 'catalog', rows: categories.map(({ id: key, name }) => ({ key, name })),
      base: prior?.versionId, mode, subject,
    });
  }

  async remove(group: Exclude<Group, 'categories' | 'settings'>, key: string, expected: Revision, attempt: WriteAttempt = {}) {
    return this.execute(async op => {
      const recovering = attempt.publicationBase !== undefined;
      await this.checkOnline(op);
      await this.publish(op, async (tx, marker) => {
        const ref = this.ref(group, key);
        const current = await tx.get(ref);
        if (!matches(current, expected)) throw recovering ? offline(true) : conflict();
        tx.delete(ref);
        this.advance(tx, marker);
        op.check();
        attempt.publicationBase ??= marker.data()?.revision ?? 0;
      });
    });
  }

  async convertBooking(key: string, expected: Revision, operationId: string = crypto.randomUUID(),
    attempt: WriteAttempt = {}, draft?: Draft<'bills'>) {
    const id = convertedBillId(key);
    return this.execute(async op => {
      await this.checkOnline(op);
      const target = this.ref('bills', id);
      const recovering = attempt.publicationBase !== undefined;
      const confirmed = (bill: DocumentSnapshot) => {
        const sourceVersion = attempt.sourceVersion ?? expected.snapshotId;
        return bill.get('sourceBookingId') === key && (bill.get('createOperationId') === operationId
          || (!draft && sourceVersion !== undefined && bill.get('versionId') === sourceVersion));
      };
      const checkSource = (booking: DocumentSnapshot, existing: DocumentSnapshot) => {
        if (!booking.exists() || existing.exists()) {
          if (recovering && !existing.exists()) throw offline(true);
          throw new RepositoryError('conflict', 'Lịch hẹn đã được xử lý hoặc đã bị xóa. Hãy tải lại danh sách lịch hẹn.');
        }
        if (!matches(booking, expected)) throw recovering ? offline(true) : conflict();
      };
      let editedHeader: DocumentData | undefined;
      if (draft) {
        validateDraftKeys('bills', draft);
        validateNewTotal({ ...draft, id });
        const { items, date, ...header } = draft;
        editedHeader = { ...clean(header), date: Timestamp.fromDate(parseInstant(date)), versionId: operationId };
        const [booking, existing] = await Promise.all([
          this.readDocument(this.ref('bookings', key)), this.readDocument(target),
        ]);
        if (!booking.exists() && existing.exists() && confirmed(existing)) {
          attempt.conversionReplay = true;
          return id;
        }
        checkSource(booking, existing);
        requireData(draft.customerId === booking.get('customerId'), 'Không thể đổi liên kết khách hàng khi chuyển lịch hẹn.');
        await this.stageDraft(operationId, { group: 'bills', target: id,
          rows: items.map(({ id: rowKey, ...item }) => ({ ...clean(item), key: rowKey })),
        }, op);
      }
      try {
        attempt.conversionReplay = await this.publish(op, async (tx, marker) => {
          const source = this.ref('bookings', key);
          const [booking, existing] = await Promise.all([tx.get(source), tx.get(target)]);
          if (!booking.exists() && existing.exists() && confirmed(existing)) return true;
          if (draft) checkSource(booking, existing);
          else if (existing.exists() || !booking.exists() || !matches(booking, expected)) throw recovering ? offline(true) : conflict();
          const { bookingCreatedAt, ...data } = booking.data()!;
          attempt.sourceVersion ??= data.versionId;
          if (editedHeader) tx.update(this.ref('versions', operationId), { state: 'sealed', updatedAt: serverTimestamp() });
          tx.set(target, {
            ...(editedHeader ?? { ...data, date: serverTimestamp() }), schemaVersion: 2, revision: 1, sourceBookingId: key,
            createOperationId: operationId, lastOperationId: operationId,
            createdAtServer: serverTimestamp(), updatedAt: serverTimestamp(),
          });
          tx.delete(source);
          this.advance(tx, marker);
          op.check();
          attempt.publicationBase ??= marker.data()?.revision ?? 0;
          return false;
        });
      } catch (error) {
        if (sdkCode(error) !== 'permission-denied') throw error;
        const existing = await this.readDocument(target);
        const source = await this.readDocument(this.ref('bookings', key));
        if (source.exists() || !existing.exists() || !confirmed(existing)) throw error;
        attempt.conversionReplay = true;
      }
      return id;
    });
  }

  async discardVersion(id: string) {
    return this.execute(async op => {
      await this.checkOnline(op);
      const ref = this.ref('versions', id);
      await this.write(op, async tx => {
        const version = await tx.get(ref);
        if (version.exists() && version.get('state') !== 'purging') {
          tx.update(ref, { state: 'purging', updatedAt: serverTimestamp() });
        }
      });
      for (;;) {
        const snapshot = await getDocFromServer(ref);
        op.check();
        if (!snapshot.exists()) return;
        const count: number = snapshot.get('count');
        const rows = count ? (await this.readEntries([id], op)).get(id) ?? [] : [];
        for (const row of rows.reverse()) {
          await this.write(op, async tx => {
            const version = await tx.get(ref);
            if (version.get('count') !== row.position + 1) throw conflict();
            tx.delete(this.entry(id, row.key));
            tx.update(ref, { count: row.position, last: row.key, updatedAt: serverTimestamp() });
          });
        }
        await this.write(op, async tx => {
          const current = await tx.get(ref);
          if (current.exists() && current.get('count') === 0) tx.delete(ref);
        });
      }
    });
  }

  async exportSnapshot(): Promise<BusinessSnapshot> {
    return this.execute(async op => {
      const before = await this.checkOnline(op);
      const values = await this.workspace('export');
      const rows = await this.readEntries([...values.bills, ...values.bookings].map(row => row.versionId!), op);
      if (await this.checkOnline(op) !== before) throw conflict();
      return {
        bills: values.bills.map(({ data: { customerId, ...data }, versionId }) =>
          ({ ...data, items: this.saleItems(rows.get(versionId!)) })),
        bookings: values.bookings.map(({ data: { customerId, ...data }, versionId }) =>
          ({ ...data, items: this.saleItems(rows.get(versionId!)) })),
        services: values.services.map(row => row.data), customers: values.customers.map(row => row.data),
        categories: values.categories?.data ?? [],
        settings: (values.settings?.data ?? { shopName: 'Nail Spa', billTheme: 'default' }) as BusinessSnapshot['settings'],
      };
    });
  }
}
