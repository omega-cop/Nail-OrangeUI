import { beforeAuthStateChanged, onIdTokenChanged, type Auth, type User } from 'firebase/auth';
import {
  Timestamp, collection, doc, documentId, getDocFromServer, getDocsFromServer, limit,
  onSnapshot, orderBy, query, runTransaction, serverTimestamp, startAfter, where,
  type DocumentData, type DocumentSnapshot, type Firestore, type QueryConstraint,
  type QueryDocumentSnapshot, type QuerySnapshot, type Transaction,
} from 'firebase/firestore';
import { getDevFirestore } from '../firestore.ts';
import { businessDateBounds, parseInstant } from './businessDates.ts';
import { decode, encode, requireData, sameFields, validateDraftKeys, validateId, validateNewTotal } from './firestoreCodec.ts';
import {
  RepositoryError, type BusinessSnapshot, type CollectionGroup, type Creation, type DataRepository,
  type DocumentId, type Draft, type Group, type Page, type PageCursor, type QueryOptions, type ReadResult,
  type RecordState, type RepositoryRecords, type SalePageOptions, type Version, type WriteReceipt,
} from './repository.ts';

const collectionGroups = new Set(['bills', 'bookings', 'customers', 'services', 'categories']);
const operationDeadlineMs = 12_000;
const maxLinkedBookings = 8;

function normalize(error: unknown, writeMayHaveCommitted = false): RepositoryError {
  if (error instanceof RepositoryError) return error;
  const sdkCode = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
  switch (sdkCode) {
    case 'permission-denied': return new RepositoryError('permission-denied', 'Firestore từ chối quyền truy cập.', error);
    case 'unauthenticated': return new RepositoryError('unauthenticated', 'Phiên Firebase cần xác thực lại.', error);
    case 'not-found': return new RepositoryError('not-found', 'Document không còn tồn tại.', error);
    case 'already-exists':
    case 'aborted': return conflict();
    case 'invalid-argument':
    case 'out-of-range': return new RepositoryError('invalid-data', 'Firestore không chấp nhận dữ liệu hoặc truy vấn.', error);
    case 'resource-exhausted': return new RepositoryError('operation-limit', 'Firestore đã đạt hạn mức xử lý.', error);
    case 'deadline-exceeded':
    case 'unavailable':
    case 'cancelled':
    case 'internal':
    case 'unknown':
    case 'data-loss':
    case 'auth/network-request-failed':
      return connectivityError(writeMayHaveCommitted, error);
    default: return new RepositoryError('unexpected', 'Không thể hoàn tất thao tác Firestore.', error);
  }
}

function connectivityError(writeMayHaveCommitted: boolean, cause?: unknown): RepositoryError {
  return writeMayHaveCommitted
    ? new RepositoryError('outcome-unknown', 'Chưa xác nhận được kết quả ghi. Hãy đối chiếu trên server.', cause)
    : new RepositoryError('unavailable', 'Chưa kết nối được với Firestore.', cause);
}

function conflict(): RepositoryError {
  return new RepositoryError('conflict', 'Dữ liệu đã thay đổi trên server. Hãy đọc lại trước khi tiếp tục.');
}

function ended(): RepositoryError {
  return new RepositoryError('session-ended', 'Phiên dữ liệu đã kết thúc.');
}

function versionOf(snapshot: DocumentSnapshot): Version {
  const raw = snapshot.data();
  if (!raw) throw new RepositoryError('not-found', 'Document không còn tồn tại.');
  requireData(raw.schemaVersion === 1 && Number.isSafeInteger(raw.revision) && raw.revision > 0,
    'Phiên bản document không hợp lệ.');
  validateId(raw.createOperationId, 'Mã tạo document');
  return { revision: raw.revision, createOperationId: raw.createOperationId };
}

function expectVersion(snapshot: DocumentSnapshot, expected: Version): Version {
  if (!snapshot.exists()) throw conflict();
  const actual = versionOf(snapshot);
  if (actual.revision !== expected.revision || actual.createOperationId !== expected.createOperationId) throw conflict();
  return actual;
}

function receipt(id: string, version: Version | null): WriteReceipt {
  return { id, version, status: 'confirmed' };
}

type Operation = { assertActive(): void; commitPossible: boolean };
type Mutation = { id: string; version: Version | null; changed: boolean };

interface CursorEntry {
  snapshot: QueryDocumentSnapshot;
  signature: string;
  serial: number;
}

export function openDevFirestoreRepository(auth: Auth): Promise<DataRepository> {
  return openFirestoreRepository(getDevFirestore(auth.app), auth);
}

export async function openFirestoreRepository(db: Firestore, auth: Auth): Promise<DataRepository> {
  requireData(db.app === auth.app, 'Firestore và Authentication phải dùng cùng Firebase App.');
  requireData(db.app.options.projectId === 'nail--dev' || db.app.options.projectId === 'demo-nail-orangeui',
    'Repository chỉ hỗ trợ Firebase DEV và dự án demo.');
  try {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) throw new RepositoryError('unauthenticated', 'Cần đăng nhập để mở repository.');
    const token = await user.getIdTokenResult();
    if (auth.currentUser !== user) throw ended();
    if (!user.emailVerified || token.claims.email_verified !== true) {
      throw new RepositoryError('unverified-email', 'Cần xác minh email để mở repository.');
    }
    return new FirestoreRepository(db, auth, user);
  } catch (error) {
    throw normalize(error);
  }
}

class FirestoreRepository implements DataRepository {
  readonly uid: string;
  private readonly db: Firestore;
  private readonly auth: Auth;
  private readonly user: User;
  private readonly session = new AbortController();
  private readonly release: (() => void)[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly tickets = new WeakSet<Creation<Group>>();
  private readonly completedTickets = new WeakSet<Creation<Group>>();
  private readonly cursors = new WeakMap<PageCursor, CursorEntry>();
  private readonly cachedDocs = new Map<string, RecordState<Group> | null>();
  private readonly cachedPages = new Map<string, Page<CollectionGroup>>();
  private cursorSerial = 0;
  private writesInFlight = 0;

  constructor(db: Firestore, auth: Auth, user: User) {
    this.db = db;
    this.auth = auth;
    this.user = user;
    this.uid = user.uid;
    const stopBeforeTransition = beforeAuthStateChanged(auth, next => {
      if (next !== user) this.close();
    });
    let tokenRevision = 0;
    const stopTokenWatch = onIdTokenChanged(auth, next => {
      const revision = ++tokenRevision;
      if (next !== user || !next.emailVerified) {
        this.close();
      } else {
        void next.getIdTokenResult().then(token => {
          if (revision === tokenRevision && token.claims.email_verified !== true) this.close();
        }, () => {
          if (revision === tokenRevision) this.close();
        });
      }
    });
    this.release.push(stopBeforeTransition, stopTokenWatch);
  }

  close(): void {
    if (this.session.signal.aborted) return;
    this.session.abort();
    for (const stop of this.release) stop();
    for (const stop of this.listeners) stop();
    this.release.length = 0;
    this.listeners.clear();
    this.clearCache();
  }

  private assertActive(): void {
    if (this.session.signal.aborted || this.auth.currentUser !== this.user || !this.user.emailVerified) {
      this.close();
      throw ended();
    }
  }

  private isActive(): boolean {
    return !this.session.signal.aborted && this.auth.currentUser === this.user && this.user.emailVerified;
  }

  private clearCache(): void {
    this.cachedDocs.clear();
    this.cachedPages.clear();
  }

  private async execute<T>(work: (operation: Operation) => Promise<T>, writes = false): Promise<T> {
    this.assertActive();
    let expired = false;
    const operation: Operation = {
      assertActive: () => {
        this.assertActive();
        if (expired) throw connectivityError(operation.commitPossible);
      },
      commitPossible: false,
    };
    let stop = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const interruption = new Promise<never>((_, reject) => {
      stop = () => reject(ended());
      this.session.signal.addEventListener('abort', stop, { once: true });
      timer = setTimeout(() => {
        expired = true;
        reject(connectivityError(operation.commitPossible));
      }, operationDeadlineMs);
    });
    if (writes) this.writesInFlight++;
    const started = Promise.resolve().then(() => {
      operation.assertActive();
      return work(operation);
    }).finally(() => {
      // A caller deadline cannot cancel a commit already sent to the server.
      if (writes) this.writesInFlight--;
    });
    try {
      const value = await Promise.race([interruption, started]);
      operation.assertActive();
      return value;
    } catch (error) {
      this.assertActive();
      if (operation.commitPossible) this.clearCache();
      throw normalize(error, operation.commitPossible);
    } finally {
      clearTimeout(timer);
      this.session.signal.removeEventListener('abort', stop);
    }
  }

  private groupRef(group: CollectionGroup) {
    requireData(collectionGroups.has(group), 'Nhóm dữ liệu không hợp lệ.');
    return collection(this.db, 'users', this.uid, group);
  }

  private ref<G extends Group>(group: G, id: DocumentId<G>) {
    validateId(id);
    if (group === 'settings') {
      requireData(id === 'shop', 'Cài đặt chỉ có document shop.');
      return doc(this.db, 'users', this.uid, group, 'shop');
    }
    return doc(this.groupRef(group as CollectionGroup), id);
  }

  private markerRef() {
    return doc(this.db, 'users', this.uid, 'internal', 'dataRevision');
  }

  private markerRevision(snapshot: DocumentSnapshot): number {
    if (!snapshot.exists()) return 0;
    const { revision, updatedAt } = snapshot.data()!;
    requireData(Number.isSafeInteger(revision) && revision > 0 && updatedAt instanceof Timestamp,
      'Mốc revision của tài khoản không hợp lệ.');
    return revision;
  }

  private async serverMarker(operation: Operation): Promise<number> {
    const marker = await getDocFromServer(this.markerRef());
    operation.assertActive();
    if (marker.metadata.fromCache || marker.metadata.hasPendingWrites) throw connectivityError(false);
    return this.markerRevision(marker);
  }

  private getState<G extends Group>(group: G, snapshot: DocumentSnapshot): RecordState<G> | null {
    return snapshot.exists() ? decode(group, snapshot.id, snapshot.data()) : null;
  }

  async get<G extends Group>(group: G, id: DocumentId<G>, source: 'server' | 'cache' = 'server') {
    return this.execute(async operation => {
      const ref = this.ref(group, id);
      if (source === 'cache') {
        if (!this.cachedDocs.has(ref.path)) throw connectivityError(false);
        return { data: structuredClone(this.cachedDocs.get(ref.path)) as RecordState<G> | null, source };
      }
      const result = await getDocFromServer(ref);
      operation.assertActive();
      if (result.metadata.fromCache || result.metadata.hasPendingWrites) throw connectivityError(false);
      const data = this.getState(group, result);
      this.cachedDocs.set(ref.path, structuredClone(data));
      return { data, source };
    });
  }

  private pageQuery<G extends CollectionGroup>(group: G, options: QueryOptions<G>) {
    const { limit: size = 50, after, customerId, businessDates } = options as SalePageOptions;
    const sale = group === 'bills' || group === 'bookings';
    requireData(Number.isInteger(size) && size >= 1 && size <= 100, 'Kích thước trang phải từ 1 đến 100.');
    requireData(sale || (customerId === undefined && businessDates === undefined), 'Bộ lọc chỉ áp dụng cho hóa đơn và lịch.');
    const constraints: QueryConstraint[] = [];
    if (customerId !== undefined) {
      validateId(customerId, 'ID khách hàng');
      constraints.push(where('customerId', '==', customerId));
    }
    const dates = businessDates ? businessDateBounds(businessDates) : undefined;
    if (dates) {
      constraints.push(where('date', '>=', Timestamp.fromDate(dates.start)));
      constraints.push(where('date', '<', Timestamp.fromDate(dates.end)));
    }
    const direction = group === 'bills' ? 'desc' : 'asc';
    if (sale) constraints.push(orderBy('date', direction));
    constraints.push(orderBy(documentId(), direction));
    const signature = JSON.stringify([group, customerId, dates?.start.toISOString(), dates?.end.toISOString()]);
    const entry = after && this.cursors.get(after);
    if (after) {
      requireData(entry && entry.signature === signature, 'Cursor không thuộc truy vấn hoặc phiên hiện tại.');
      constraints.push(startAfter(entry.snapshot));
    }
    constraints.push(limit(size + 1));
    return { query: query(this.groupRef(group), ...constraints), size, signature,
      cacheKey: JSON.stringify([signature, size, entry?.serial]) };
  }

  private readPage<G extends CollectionGroup>(group: G, snapshot: QuerySnapshot, size: number, signature: string): Page<G> {
    const visible = snapshot.docs.slice(0, size);
    const records = visible.map(item => decode(group, item.id, item.data()));
    let next = null;
    if (snapshot.size > size) {
      next = Object.freeze({}) as PageCursor;
      this.cursors.set(next, { snapshot: visible[visible.length - 1], signature, serial: ++this.cursorSerial });
    }
    return { records, next };
  }

  private rememberPage<G extends CollectionGroup>(group: G, key: string, page: Page<G>) {
    this.cachedPages.set(key, { records: structuredClone(page.records), next: page.next });
    for (const record of page.records) {
      this.cachedDocs.set(this.ref(group, record.data.id as DocumentId<G>).path, structuredClone(record));
    }
  }

  async list<G extends CollectionGroup>(group: G, options: QueryOptions<G> = {}, source: 'server' | 'cache' = 'server') {
    return this.execute(async operation => {
      const { query: selected, size, signature, cacheKey } = this.pageQuery(group, options);
      if (source === 'cache') {
        const cached = this.cachedPages.get(cacheKey);
        if (!cached) throw connectivityError(false);
        return { data: { records: structuredClone(cached.records), next: cached.next } as Page<G>, source };
      }
      const snapshot = await getDocsFromServer(selected);
      operation.assertActive();
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) throw connectivityError(false);
      const data = this.readPage(group, snapshot, size, signature);
      this.rememberPage(group, cacheKey, data);
      return { data, source };
    });
  }

  subscribe<G extends CollectionGroup>(
    group: G, options: QueryOptions<G>, onData: (page: ReadResult<Page<G>>) => void,
    onError: (error: RepositoryError) => void,
  ): () => void {
    this.assertActive();
    const { query: selected, size, signature, cacheKey } = this.pageQuery(group, options);
    let listening = true;
    let lastServerPage: Page<G> | undefined;
    const unsubscribe = onSnapshot(selected, { includeMetadataChanges: true }, snapshot => {
      if (!listening || !this.isActive() || snapshot.metadata.hasPendingWrites) return;
      if (snapshot.metadata.fromCache) {
        if (lastServerPage) {
          onData({ data: { records: structuredClone(lastServerPage.records), next: lastServerPage.next }, source: 'cache' });
        }
        return;
      }
      let page: Page<G>;
      try {
        page = this.readPage(group, snapshot, size, signature);
        this.rememberPage(group, cacheKey, page);
        lastServerPage = { records: structuredClone(page.records), next: page.next };
      } catch (error) {
        onError(normalize(error));
        return;
      }
      onData({ data: page, source: 'server' });
    }, error => {
      if (listening && this.isActive()) onError(normalize(error));
    });
    const stop = () => {
      listening = false;
      unsubscribe();
      this.listeners.delete(stop);
    };
    this.listeners.add(stop);
    return stop;
  }

  reserveCreate<G extends Group>(group: G): Creation<G> {
    this.assertActive();
    const id = group === 'settings' ? 'shop' : doc(this.groupRef(group as CollectionGroup)).id;
    const ticket = Object.freeze({ group, id: id as DocumentId<G>, operationId: crypto.randomUUID() });
    this.tickets.add(ticket);
    return ticket;
  }

  private checkTicket<G extends Group>(ticket: Creation<G>) {
    requireData(this.tickets.has(ticket), 'Yêu cầu tạo không thuộc phiên dữ liệu hiện tại.');
    return this.ref(ticket.group, ticket.id);
  }

  private async mutate(work: (tx: Transaction, marker: number, operation: Operation) => Promise<Mutation>) {
    const result = await this.execute(async operation => {
      if (globalThis.navigator?.onLine === false) throw connectivityError(false);
      // Transaction RPCs can still run with the SDK network disabled. Require a server read first.
      await this.serverMarker(operation);
      for (let attempt = 0; attempt < 3; attempt++) {
        let readRevision: number | undefined;
        try {
          return await runTransaction(this.db, async tx => {
            operation.assertActive();
            const marker = this.markerRef();
            readRevision = this.markerRevision(await tx.get(marker));
            operation.assertActive();
            const change = await work(tx, readRevision, operation);
            operation.assertActive();
            if (change.changed) {
              if (globalThis.navigator?.onLine === false) throw connectivityError(false);
              tx.set(marker, { revision: readRevision + 1, updatedAt: serverTimestamp() });
              operation.commitPossible = true;
            }
            return change;
          }, { maxAttempts: 1 });
        } catch (error) {
          operation.assertActive();
          if (!operation.commitPossible) throw error;
          const normalized = normalize(error, true);
          if (normalized.code === 'conflict') {
            operation.commitPossible = false;
            continue;
          }
          if (normalized.code !== 'permission-denied') throw normalized;
          operation.commitPossible = false;
          // Rules can reject the stale marker before the transaction reports an optimistic conflict.
          if (await this.serverMarker(operation) === readRevision) throw normalized;
        }
      }
      throw conflict();
    }, true);
    this.assertActive();
    if (result.changed) this.clearCache();
    return receipt(result.id, result.version);
  }

  private setNew(tx: Transaction, ref: ReturnType<FirestoreRepository['ref']>, data: DocumentData, operationId: string): Version {
    const version = { revision: 1, createOperationId: operationId };
    tx.set(ref, { ...data, ...version, schemaVersion: 1, createdAtServer: serverTimestamp(), updatedAt: serverTimestamp() });
    return version;
  }

  private replace(tx: Transaction, snapshot: QueryDocumentSnapshot, data: DocumentData): Version {
    const current = versionOf(snapshot);
    const version = { ...current, revision: current.revision + 1 };
    tx.set(snapshot.ref, { ...data, ...version, schemaVersion: 1, createdAtServer: snapshot.data().createdAtServer,
      updatedAt: serverTimestamp() });
    return version;
  }

  private verifyExistingCreate<G extends Group>(
    snapshot: QueryDocumentSnapshot, ticket: Creation<G>, data: DocumentData,
  ): Version {
    const state = decode(ticket.group, snapshot.id, snapshot.data());
    if (state.version.createOperationId !== ticket.operationId || !sameFields(encode[ticket.group](state.data, false), data)) {
      throw conflict();
    }
    return state.version;
  }

  async create<G extends Group>(ticket: Creation<G>, data: Draft<NoInfer<G>>) {
    this.assertActive();
    const ref = this.checkTicket(ticket);
    validateDraftKeys(ticket.group, data);
    const input = { ...data, id: ticket.id } as RepositoryRecords[G];
    const fields = encode[ticket.group](input);
    if (ticket.group === 'bills' || ticket.group === 'bookings') {
      validateNewTotal(input as RepositoryRecords['bills'] | RepositoryRecords['bookings']);
    }
    const result = await this.mutate(async tx => {
      const current = await tx.get(ref);
      if (current.exists()) {
        return { id: ref.id, version: this.verifyExistingCreate(current, ticket, fields), changed: false };
      }
      if (this.completedTickets.has(ticket)) throw conflict();
      const stored = ticket.group === 'bookings' ? { ...fields, bookingCreatedAt: serverTimestamp() } : fields;
      return { id: ref.id, version: this.setNew(tx, ref, stored, ticket.operationId), changed: true };
    });
    this.assertActive();
    this.completedTickets.add(ticket);
    return result;
  }

  async update<G extends Group>(group: G, id: DocumentId<G>, expected: Version, patch: Partial<Draft<NoInfer<G>>>) {
    this.assertActive();
    const ref = this.ref(group, id);
    const changes = structuredClone(patch);
    validateDraftKeys(group, changes);
    return this.mutate(async tx => {
      const current = await tx.get(ref);
      expectVersion(current, expected);
      if (!current.exists()) throw conflict();
      const prior = decode(group, current.id, current.data()).data;
      const next = { ...prior, ...changes, id } as RepositoryRecords[G];
      let fields: DocumentData = encode[group](next);
      if (group === 'bills' || group === 'bookings') {
        const keys = ['items', 'total', 'discountType', 'discountValue'] as const;
        const previousSale = prior as RepositoryRecords['bills'];
        const editedSale = next as RepositoryRecords['bills'];
        if (keys.some(key => !sameFields(previousSale[key], editedSale[key]))) validateNewTotal(editedSale);
        if (previousSale.date === editedSale.date) fields = { ...fields, date: current.data().date };
      }
      const stored = group === 'bookings' ? { ...fields, bookingCreatedAt: current.data().bookingCreatedAt } : fields;
      return { id, version: this.replace(tx, current, stored), changed: true };
    });
  }

  async delete<G extends Group>(group: G, id: DocumentId<G>, expected: Version) {
    this.assertActive();
    const ref = this.ref(group, id);
    return this.mutate(async tx => {
      expectVersion(await tx.get(ref), expected);
      tx.delete(ref);
      return { id, version: null, changed: true };
    });
  }

  async convertBooking(id: string, expected: Version) {
    this.assertActive();
    const source = this.ref('bookings', id);
    const target = this.ref('bills', 'booking_' + id);
    const operationId = crypto.randomUUID();
    return this.mutate(async tx => {
      const booking = await tx.get(source);
      const bill = await tx.get(target);
      if (bill.exists()) {
        if (!booking.exists() && bill.data().sourceBookingId === id) {
          return { id: target.id, version: versionOf(bill), changed: false };
        }
        throw conflict();
      }
      if (!booking.exists()) throw new RepositoryError('not-found', 'Lịch và hóa đơn đích đều không còn trên server.');
      expectVersion(booking, expected);
      const state = decode('bookings', id, booking.data());
      // Pick the stored snapshot fields without recalculating totals or truncating lists.
      const fields = encode.bookings(state.data, false);
      const version = this.setNew(tx, target, { ...fields, date: serverTimestamp(), sourceBookingId: id }, operationId);
      tx.delete(source);
      return { id: target.id, version, changed: true };
    });
  }

  async addCategory(ticket: Creation<'categories'>, data: Draft<'categories'>, settings: Version) {
    this.assertActive();
    const ref = this.checkTicket(ticket);
    validateDraftKeys('categories', data);
    const fields = encode.categories({ ...data, id: ref.id });
    const result = await this.mutate(async tx => {
      const current = await tx.get(ref);
      const shop = await tx.get(this.ref('settings', 'shop'));
      if (!shop.exists()) throw conflict();
      const state = decode('settings', 'shop', shop.data());
      if (current.exists()) {
        if (!state.data.categoryOrder.includes(ref.id)) throw conflict();
        return { id: ref.id, version: this.verifyExistingCreate(current, ticket, fields), changed: false };
      }
      if (this.completedTickets.has(ticket)) throw conflict();
      expectVersion(shop, settings);
      const next = encode.settings({ ...state.data, categoryOrder: [...state.data.categoryOrder, ref.id] });
      this.replace(tx, shop, next);
      return { id: ref.id, version: this.setNew(tx, ref, fields, ticket.operationId), changed: true };
    });
    this.assertActive();
    this.completedTickets.add(ticket);
    return result;
  }

  async removeCategory(id: string, expected: Version, settings: Version) {
    this.assertActive();
    const ref = this.ref('categories', id);
    return this.mutate(async tx => {
      const category = await tx.get(ref);
      const shop = await tx.get(this.ref('settings', 'shop'));
      expectVersion(category, expected);
      expectVersion(shop, settings);
      if (!shop.exists()) throw conflict();
      const { data } = decode('settings', 'shop', shop.data());
      this.replace(tx, shop, encode.settings({ ...data, categoryOrder: data.categoryOrder.filter(value => value !== id) }));
      tx.delete(ref);
      return { id, version: null, changed: true };
    });
  }

  async reorderCategories(order: string[], settings: Version) {
    this.assertActive();
    const nextOrder = [...order];
    return this.mutate(async tx => {
      const shop = await tx.get(this.ref('settings', 'shop'));
      expectVersion(shop, settings);
      if (!shop.exists()) throw conflict();
      const { data } = decode('settings', 'shop', shop.data());
      requireData(nextOrder.length === data.categoryOrder.length && nextOrder.every(id => data.categoryOrder.includes(id)),
        'Thứ tự mới phải giữ đủ các danh mục hiện có.');
      const version = this.replace(tx, shop, encode.settings({ ...data, categoryOrder: nextOrder }));
      return { id: shop.id, version, changed: true };
    });
  }

  async renameCustomer(id: string, expected: Version, name: string, activeBookingsFrom?: string) {
    if (activeBookingsFrom === undefined) return this.update('customers', id, expected, { name });
    return this.changeCustomerAndBookings(id, expected, activeBookingsFrom, { name });
  }

  async deleteCustomerWithRecords(id: string, expected: Version, activeBookingsFrom: string) {
    return this.changeCustomerAndBookings(id, expected, activeBookingsFrom, null);
  }

  private async changeCustomerAndBookings(id: string, expected: Version, from: string, change: { name: string } | null) {
    this.assertActive();
    const customer = this.ref('customers', id);
    const start = Timestamp.fromDate(parseInstant(from));
    const linked = query(this.groupRef('bookings'),
      where('customerId', '==', id), where('date', '>=', start), orderBy('date'), limit(maxLinkedBookings + 1));
    const prepared = await this.execute(async operation => {
      const marker = await this.serverMarker(operation);
      const bookings = await getDocsFromServer(linked);
      if (bookings.metadata.fromCache || bookings.metadata.hasPendingWrites) throw connectivityError(false);
      if (bookings.size > maxLinkedBookings) {
        throw new RepositoryError('operation-limit', 'Thao tác vượt số lịch an toàn trong một transaction.');
      }
      return { marker, bookings: bookings.docs };
    });
    return this.mutate(async (tx, marker) => {
      if (marker !== prepared.marker) throw conflict();
      const profile = await tx.get(customer);
      expectVersion(profile, expected);
      if (!profile.exists()) throw conflict();
      const bookings = await Promise.all(prepared.bookings.map(item => tx.get(item.ref)));
      for (const [index, item] of bookings.entries()) expectVersion(item, versionOf(prepared.bookings[index]));
      if (!change) {
        for (const item of bookings) tx.delete(item.ref);
        tx.delete(customer);
        return { id, version: null, changed: true };
      }
      const profileFields = encode.customers({ ...decode('customers', id, profile.data()).data, ...change });
      for (const item of bookings) {
        if (!item.exists()) throw conflict();
        const { data } = decode('bookings', item.id, item.data());
        this.replace(tx, item, {
          ...encode.bookings({ ...data, customerName: change.name }, false),
          date: item.data().date,
          bookingCreatedAt: item.data().bookingCreatedAt,
        });
      }
      return { id, version: this.replace(tx, profile, profileFields), changed: true };
    });
  }

  async exportSnapshot(): Promise<BusinessSnapshot> {
    return this.execute(async operation => {
      if (this.writesInFlight) throw conflict();
      const before = await this.serverMarker(operation);
      const scan = async <G extends CollectionGroup>(group: G) => {
        const rows: RepositoryRecords[G][] = [];
        let cursor: PageCursor | null = null;
        do {
          operation.assertActive();
          const { query: selected, size, signature } = this.pageQuery(group, { limit: 100, after: cursor ?? undefined });
          const snapshot: QuerySnapshot = await getDocsFromServer(selected);
          operation.assertActive();
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) throw connectivityError(false);
          const page: Page<G> = this.readPage(group, snapshot, size, signature);
          rows.push(...page.records.map(record => record.data));
          cursor = page.next;
        } while (cursor);
        return rows;
      };
      const [billRows, bookingRows, customers, services, categories, shop] = await Promise.all([
        scan('bills'), scan('bookings'), scan('customers'), scan('services'), scan('categories'),
        getDocFromServer(this.ref('settings', 'shop')),
      ]);
      if (shop.metadata.fromCache || shop.metadata.hasPendingWrites) throw connectivityError(false);
      operation.assertActive();
      if (await this.serverMarker(operation) !== before || this.writesInFlight) throw conflict();
      const settings = this.getState('settings', shop)?.data;
      const rank = new Map(settings?.categoryOrder.map((id, i) => [id, i]));
      categories.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.id.localeCompare(b.id));
      return {
        bills: billRows.map(({ customerId, sourceBookingId, ...bill }) => bill),
        bookings: bookingRows.map(({ customerId, ...booking }) => booking),
        customers, services, categories,
        settings: { shopName: settings?.shopName ?? 'Nail Spa', billTheme: settings?.billTheme ?? 'default' },
      };
    });
  }
}
