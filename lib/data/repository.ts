import type { Bill, Booking, Customer, PredefinedService, ServiceCategory } from '../../types.ts';

export type BillTheme = 'default' | 'blue' | 'gold' | 'green' | 'orange';

export interface ShopSettings {
  id: 'shop';
  shopName: string;
  billTheme: BillTheme;
  categoryOrder: string[];
  defaultsVersion?: number;
}

export interface RepositoryRecords {
  bills: Bill & { customerId?: string; sourceBookingId?: string };
  bookings: Booking & { customerId?: string };
  customers: Customer;
  services: PredefinedService;
  categories: ServiceCategory;
  settings: ShopSettings;
}

export type Group = keyof RepositoryRecords;
export type CollectionGroup = Exclude<Group, 'settings'>;
export type DocumentId<G extends Group> = RepositoryRecords[G]['id'];
export type Draft<G extends Group> = Omit<RepositoryRecords[G],
  'id' | (G extends 'bills' ? 'sourceBookingId' : G extends 'bookings' ? 'createdAt' : never)>;

// The creation ID prevents a stale edit from matching a recreated singleton at revision 1.
export interface Version {
  readonly revision: number;
  readonly createOperationId: string;
}

export interface RecordState<G extends Group> {
  readonly data: RepositoryRecords[G];
  readonly version: Version;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Creation<G extends Group> {
  readonly group: G;
  readonly id: DocumentId<G>;
  readonly operationId: string;
}

export interface WriteReceipt {
  readonly id: string;
  readonly status: 'confirmed';
  readonly version: Version | null;
}

export interface BusinessDateRange {
  readonly from: string;
  readonly through: string;
}

export interface PageOptions {
  readonly limit?: number;
  readonly after?: PageCursor;
}

export interface SalePageOptions extends PageOptions {
  readonly customerId?: string;
  readonly businessDates?: BusinessDateRange;
}

export type QueryOptions<G extends CollectionGroup> = G extends 'bills' | 'bookings'
  ? SalePageOptions : PageOptions;

declare const cursorBrand: unique symbol;
export type PageCursor = { readonly [cursorBrand]: true };

export interface ReadResult<T> {
  readonly data: T;
  readonly source: 'server' | 'cache';
}

export interface Page<G extends CollectionGroup> {
  readonly records: readonly RecordState<G>[];
  readonly next: PageCursor | null;
}

export interface BusinessSnapshot {
  bills: Bill[];
  bookings: Booking[];
  customers: Customer[];
  services: PredefinedService[];
  categories: ServiceCategory[];
  settings: Pick<ShopSettings, 'shopName' | 'billTheme'>;
}

export type RepositoryErrorCode =
  | 'unauthenticated' | 'unverified-email' | 'session-ended' | 'permission-denied'
  | 'invalid-data' | 'not-found' | 'conflict' | 'unavailable' | 'outcome-unknown'
  | 'operation-limit' | 'unexpected';

export class RepositoryError extends Error {
  readonly code: RepositoryErrorCode;
  readonly originalError?: unknown;

  constructor(code: RepositoryErrorCode, message: string, originalError?: unknown) {
    super(message);
    this.name = 'RepositoryError';
    this.code = code;
    this.originalError = originalError;
  }
}

export interface DataRepository {
  readonly uid: string;
  close(): void;
  get<G extends Group>(group: G, id: DocumentId<G>, source?: 'server' | 'cache'):
    Promise<ReadResult<RecordState<G> | null>>;
  list<G extends CollectionGroup>(group: G, options?: QueryOptions<G>, source?: 'server' | 'cache'):
    Promise<ReadResult<Page<G>>>;
  subscribe<G extends CollectionGroup>(
    group: G, options: QueryOptions<G>,
    onData: (page: ReadResult<Page<G>>) => void, onError: (error: RepositoryError) => void,
  ): () => void;
  reserveCreate<G extends Group>(group: G): Creation<G>;
  create<G extends Group>(ticket: Creation<G>, data: Draft<NoInfer<G>>): Promise<WriteReceipt>;
  update<G extends Group>(group: G, id: DocumentId<G>, expected: Version, patch: Partial<Draft<NoInfer<G>>>):
    Promise<WriteReceipt>;
  delete<G extends Group>(group: G, id: DocumentId<G>, expected: Version): Promise<WriteReceipt>;
  convertBooking(id: string, expected: Version): Promise<WriteReceipt>;
  addCategory(ticket: Creation<'categories'>, data: Draft<'categories'>, settings: Version): Promise<WriteReceipt>;
  removeCategory(id: string, expected: Version, settings: Version): Promise<WriteReceipt>;
  reorderCategories(order: string[], settings: Version): Promise<WriteReceipt>;
  renameCustomer(id: string, expected: Version, name: string, activeBookingsFrom?: string): Promise<WriteReceipt>;
  deleteCustomerWithRecords(id: string, expected: Version, activeBookingsFrom: string): Promise<WriteReceipt>;
  exportSnapshot(): Promise<BusinessSnapshot>;
}
