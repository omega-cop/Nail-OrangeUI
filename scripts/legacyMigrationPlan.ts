import { createHash } from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { businessDate, parseInstant } from '../lib/data/businessDates.ts';
import { encode, validateId, validateNewTotal } from '../lib/data/firestoreCodec.ts';
import type { RepositoryRecords } from '../lib/data/repository.ts';

type SaleGroup = 'bills' | 'bookings';
type Value = string | number | boolean | Timestamp;
type Fields = Record<string, Value>;
export interface MigrationDocument {
  path: string;
  fields: Fields;
  serverTimes?: readonly string[];
}

const groups = ['bills', 'bookings', 'customers', 'services', 'categories', 'settings'] as const;
const saleKeys = ['id', 'customerName', 'customerId', 'date', 'items', 'total', 'discountType', 'discountValue', 'note'];
const headerTimes = ['createdAtServer', 'updatedAt'] as const;
const v2Rows = Number.MAX_SAFE_INTEGER;

function object(value: unknown, keys: readonly string[]) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).some(key => !keys.includes(key))) {
    throw new Error('Object contains unexpected fields or is invalid.');
  }
  return value as Record<string, unknown>;
}

function records<T>(value: unknown, group: string, keys: readonly string[], convert: (row: Record<string, unknown>) => T) {
  if (!Array.isArray(value)) throw new Error(`${group} must be an array.`);
  const ids = new Set<string>();
  return value.map((entry, index) => {
    try {
      const row = object(entry, keys);
      validateId(row.id);
      if (ids.has(row.id)) throw new Error('Duplicate ID.');
      ids.add(row.id);
      return convert(row);
    } catch (error) {
      throw new Error(`${group}[${index}]: ${error instanceof Error ? error.message : 'Invalid record'}`);
    }
  });
}

function sale<T extends SaleGroup>(group: T, row: Record<string, unknown>) {
  const items = records(row.items, 'items', ['id', 'serviceId', 'name', 'variantName', 'price', 'quantity'], item => item);
  const data = { ...row, items } as unknown as RepositoryRecords[T];
  const { date, items: lines, ...header } = encode[group](data, true, v2Rows);
  validateNewTotal(data);
  return {
    id: data.id, rows: lines.map(({ id: key, ...line }) => ({ ...line, key })),
    header: { ...header, date: Timestamp.fromMillis(date.toMillis()) },
    createdAt: row.createdAt === undefined ? undefined : Timestamp.fromDate(parseInstant(row.createdAt as string)),
  };
}

function summarizeDates(values: Timestamp[]) {
  const days = values.map(value => businessDate(value.toDate().toISOString())).sort();
  return { first: days[0] ?? null, last: days.at(-1) ?? null };
}

export function planLegacyMigration(bytes: Buffer) {
  let input: unknown;
  try { input = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, '')); }
  catch { throw new Error('Invalid backup JSON.'); }
  const backup = object(input, [...groups, 'schemaVersion', 'exportedAt']);
  if (backup.schemaVersion !== undefined && backup.schemaVersion !== 1 && backup.schemaVersion !== 2) {
    throw new Error('Unsupported backup schemaVersion.');
  }
  if (backup.exportedAt !== undefined) parseInstant(backup.exportedAt as string);
  const bills = records(backup.bills, 'bills', [...saleKeys, 'sourceBookingId', 'createdAt'], row => sale('bills', row));
  const bookings = records(backup.bookings, 'bookings', [...saleKeys, 'createdAt'], row => sale('bookings', row));
  let omittedEmptyCustomerDob = 0;
  const customers = records(backup.customers, 'customers', ['id', 'name', 'phone', 'dob'], row => {
    const { dob, ...fields } = row;
    if (dob === '') omittedEmptyCustomerDob++;
    const data = { ...fields, dob: dob === '' ? undefined : dob } as RepositoryRecords['customers'];
    return { id: data.id, fields: encode.customers(data) };
  });
  const services = records(backup.services, 'services', ['id', 'name', 'price', 'priceType', 'variants', 'allowQuantity', 'categoryId'], row => {
    const variants = row.variants === undefined ? undefined
      : records(row.variants, 'variants', ['id', 'name', 'price'], item => item);
    const data = { ...row, variants } as unknown as RepositoryRecords['services'];
    const { variants: choices, ...fields } = encode.services(data, true, v2Rows);
    return { id: data.id, fields, rows: (choices ?? []).map(({ id: key, ...choice }) => ({ ...choice, key })) };
  });
  let categories = records(backup.categories, 'categories', ['id', 'name'], row => ({
    key: row.id as string, ...encode.categories(row as unknown as RepositoryRecords['categories']),
  }));
  const shop = object(backup.settings, ['shopName', 'billTheme', 'categoryOrder']);
  if (shop.categoryOrder !== undefined) {
    const byId = new Map(categories.map(row => [row.key, row]));
    const order = shop.categoryOrder;
    if (!Array.isArray(order) || order.length !== byId.size || new Set(order).size !== order.length
      || order.some(id => typeof id !== 'string' || !byId.has(id))) throw new Error('settings.categoryOrder must match category IDs.');
    categories = order.map(id => byId.get(id)!);
  }
  const originalCategoryCount = categories.length;
  const categoryIds = new Set(categories.map(category => category.key));
  const missingCategoryReferences = new Map<string, number>();
  for (const { fields: { categoryId } } of services) {
    if (categoryId === undefined || categoryIds.has(categoryId)) continue;
    missingCategoryReferences.set(categoryId, (missingCategoryReferences.get(categoryId) ?? 0) + 1);
  }
  const addedCategories = [...missingCategoryReferences].map(([id, serviceCount]) => ({ id, name: 'Chưa phân loại', serviceCount }));
  categories.push(...addedCategories.map(({ id: key, name }) => ({ key, name })));
  const { shopName, billTheme } = encode.settings({ id: 'shop', shopName: shop.shopName as string,
    billTheme: (shop.billTheme === undefined ? 'default' : shop.billTheme) as RepositoryRecords['settings']['billTheme'], categoryOrder: [] });

  const documents: MigrationDocument[] = [];
  function stage(group: SaleGroup | 'categories' | 'services', target: string, version: string, rows: Array<Fields & { key: string }>) {
    const isSale = group === 'bills' || group === 'bookings';
    documents.push({ path: `versions/${version}`, fields: { group, target, expected: rows.length, count: rows.length,
      last: rows.at(-1)?.key ?? '', subtotal: isSale ? rows.reduce((sum, row) => sum + Number(row.price), 0) : 0,
      state: 'sealed', base: '', mode: group === 'categories' ? 'order' : '', subject: group === 'categories' ? 'catalog' : '' }, serverTimes: ['updatedAt'] });
    rows.forEach((row, position) => documents.push({ path: `entries/${version}:${row.key}`, fields: { ...row, version, position } }));
  }
  function header(group: typeof groups[number], id: string, fields: Fields, rows?: Array<Fields & { key: string }>) {
    const operationId = 'legacy-' + createHash('sha256').update(`${group}/${id}`).digest('hex').slice(0, 48);
    if (rows) stage(group as SaleGroup | 'categories' | 'services', id, operationId, rows);
    documents.push({ path: `${group}/${id}`, fields: { ...fields, ...(rows && { versionId: operationId }),
      schemaVersion: 2, revision: 1, createOperationId: operationId, lastOperationId: operationId }, serverTimes: headerTimes });
  }
  header('categories', 'catalog', {}, categories);
  header('settings', 'shop', { shopName, billTheme });
  for (const record of customers) header('customers', record.id, record.fields);
  for (const service of services) header('services', service.id, service.fields, service.rows);
  for (const [index, bill] of bills.entries()) {
    if ('sourceBookingId' in bill.header && bill.id !== 'booking_' + bill.header.sourceBookingId) {
      throw new Error(`bills[${index}]: sourceBookingId conflicts with the v2 invoice ID.`);
    }
    if (bill.createdAt) documents.push({ path: `migrationHistory/${bill.id}`, fields: { createdAt: bill.createdAt } });
    header('bills', bill.id, bill.header, bill.rows);
  }
  for (const [index, booking] of bookings.entries()) {
    const embedded = /^booking-(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)/.exec(booking.id)?.[1];
    const bookingCreatedAt = booking.createdAt ?? (embedded && Timestamp.fromDate(parseInstant(embedded)));
    if (!bookingCreatedAt) throw new Error(`bookings[${index}]: cannot recover the booking creation time.`);
    header('bookings', booking.id, { ...booking.header, bookingCreatedAt }, booking.rows);
  }
  documents.push({ path: 'internal/dataRevision', fields: { revision: 1 }, serverTimes: ['updatedAt'] });
  if (new Set(documents.map(row => row.path)).size !== documents.length) throw new Error('Duplicate v2 document path.');

  return {
    documents,
    fingerprint: createHash('sha256').update(bytes).digest('hex'),
    counts: { bills: bills.length, bookings: bookings.length, customers: customers.length,
      services: services.length, categories: categories.length, settings: 1 },
    originalCategoryCount,
    saleLineCount: [...bills, ...bookings].reduce((sum, sale) => sum + sale.rows.length, 0),
    normalizations: { omittedEmptyCustomerDob, addedCategories },
    revenue: bills.reduce((sum, bill) => sum + bill.header.total, 0),
    billDays: summarizeDates(bills.map(bill => bill.header.date)),
  };
}
