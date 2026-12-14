import { Timestamp, type DocumentData } from 'firebase/firestore';
import type { PriceVariant, ServiceItem } from '../../types.ts';
import { parseDateOnly, parseInstant } from './businessDates.ts';
import { RepositoryError, type Group, type RecordState, type RepositoryRecords, type Version } from './repository.ts';

export const schemaLimits = { saleItems: 6, serviceVariants: 6, categoryOrder: 20 } as const;
const maxAmount = 1_000_000_000_000;
const themes = ['default', 'blue', 'gold', 'green', 'orange'];
const saleKeys = ['customerName', 'customerId', 'date', 'items', 'total', 'discountType', 'discountValue', 'note'];
const draftKeys: Record<Group, readonly string[]> = {
  bills: saleKeys,
  bookings: saleKeys,
  customers: ['name', 'phone', 'dob'],
  services: ['name', 'price', 'priceType', 'allowQuantity', 'categoryId', 'variants'],
  categories: ['name'],
  settings: ['shopName', 'billTheme', 'categoryOrder', 'defaultsVersion'],
};

export function requireData(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RepositoryError('invalid-data', message);
}

function validateKeys(data: object, keys: readonly string[]) {
  requireData(data && Object.keys(data).every(key => keys.includes(key)), 'Dữ liệu có trường ngoài schema.');
}

export function validateDraftKeys(group: Group, draft: object) {
  validateKeys(draft, draftKeys[group]);
}

export function validateId(id: unknown, label = 'ID'): asserts id is string {
  requireData(typeof id === 'string' && /^[-A-Za-z0-9_.:]{1,128}$/.test(id)
    && id !== '.' && id !== '..' && !/^__.*__$/.test(id), label + ' không hợp lệ.');
}

function label(value: unknown, length = 160): asserts value is string {
  requireData(typeof value === 'string' && value.length <= length && /\S/u.test(value),
    'Tên phải có nội dung và nằm trong độ dài schema.');
}

function amount(value: unknown): asserts value is number {
  requireData(typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= maxAmount,
    'Số tiền nằm ngoài phạm vi schema.');
}

function boundedList<T>(values: T[], minimum: number, maximum: number, name: string) {
  requireData(Array.isArray(values) && values.length >= minimum && values.length <= maximum,
    name + ' yêu cầu từ ' + minimum + ' đến ' + maximum + ' mục.');
}

function distinct(values: string[], name: string) {
  requireData(new Set(values).size === values.length, name + ' chứa ID trùng lặp.');
}

function itemFields(item: ServiceItem, writing: boolean): ServiceItem {
  requireData(item && typeof item.id === 'string' && typeof item.serviceId === 'string'
    && typeof item.name === 'string', 'Dòng dịch vụ thiếu ID hoặc tên.');
  if (writing) {
    validateKeys(item, ['id', 'serviceId', 'name', 'price', 'quantity', 'variantName']);
    validateId(item.id, 'ID dòng dịch vụ');
    validateId(item.serviceId, 'ID dịch vụ');
    label(item.name);
  }
  amount(item.price);
  requireData(Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 1000,
    'Số lượng dịch vụ nằm ngoài phạm vi schema.');
  const { id, serviceId, name, price, quantity, variantName } = item;
  requireData(variantName === undefined || (typeof variantName === 'string' && (!writing || variantName.length <= 160)),
    'Tên biến thể không hợp lệ.');
  return { id, serviceId, name, price, quantity, ...(variantName === undefined ? {} : { variantName }) };
}

type Sale = RepositoryRecords['bills'] | RepositoryRecords['bookings'];
function saleFields(data: Sale, writing: boolean, maxRows: number = schemaLimits.saleItems) {
  const { customerName, customerId, items, total, discountType, discountValue, note } = data;
  label(customerName);
  if (customerId !== undefined) validateId(customerId, 'ID khách hàng');
  boundedList(items, 1, maxRows, 'Dòng dịch vụ');
  const snapshot = items.map(item => itemFields(item, writing));
  if (writing) distinct(snapshot.map(item => item.id), 'Dòng dịch vụ');
  amount(total);
  if (discountValue !== undefined || discountType !== undefined) {
    requireData(discountType === 'amount' || discountType === 'percent', 'Kiểu giảm giá không hợp lệ.');
    amount(discountValue);
    requireData(discountType !== 'percent' || discountValue <= 100, 'Phần trăm giảm giá vượt 100.');
  }
  requireData(note === undefined || (typeof note === 'string' && note.length <= 2000), 'Ghi chú không hợp lệ.');
  return {
    customerName, items: snapshot, total,
    ...(customerId === undefined ? {} : { customerId }),
    ...(discountType === undefined ? {} : { discountType, discountValue }),
    ...(note === undefined ? {} : { note }),
  };
}

export function validateNewTotal(data: Sale) {
  const { items, discountValue, discountType, total } = data;
  const subtotal = items.reduce((sum, item) => sum + item.price, 0);
  const discount = discountType === 'percent' ? Math.round(subtotal * ((discountValue ?? 0) / 100)) : discountValue ?? 0;
  requireData(total === Math.max(0, subtotal - discount), 'Tổng tiền không khớp dòng dịch vụ và giảm giá.');
}

function variantFields(variant: PriceVariant, writing: boolean): PriceVariant {
  requireData(variant, 'Biến thể không hợp lệ.');
  if (writing) validateKeys(variant, ['id', 'name', 'price']);
  validateId(variant.id, 'ID biến thể');
  label(variant.name);
  amount(variant.price);
  return { id: variant.id, name: variant.name, price: variant.price };
}

function serviceFields(data: RepositoryRecords['services'], writing: boolean, maxRows: number = schemaLimits.serviceVariants) {
  const { name, price, priceType = writing ? 'fixed' : undefined,
    allowQuantity = writing ? false : undefined, categoryId, variants } = data;
  label(name);
  amount(price);
  requireData(typeof allowQuantity === 'boolean', 'Thiếu thiết lập số lượng của dịch vụ.');
  if (categoryId !== undefined) validateId(categoryId, 'ID danh mục');
  if (priceType === 'fixed') {
    requireData(variants === undefined || (Array.isArray(variants) && variants.length === 0),
      'Dịch vụ giá cố định không được có biến thể.');
  } else {
    requireData(priceType === 'variable' && price === 0 && variants !== undefined,
      'Dịch vụ theo biến thể yêu cầu các biến thể và giá cơ sở bằng 0.');
    boundedList(variants, 1, maxRows, 'Biến thể dịch vụ');
  }
  const choices = variants?.map(variant => variantFields(variant, writing));
  if (writing && choices) distinct(choices.map(variant => variant.id), 'Biến thể dịch vụ');
  return { name, price, priceType, allowQuantity,
    ...(categoryId === undefined ? {} : { categoryId }), ...(choices === undefined ? {} : { variants: choices }) };
}

function customerFields(data: RepositoryRecords['customers'], writing: boolean) {
  const { name, phone, dob } = data;
  label(name);
  requireData(phone === undefined || (typeof phone === 'string' && phone.length <= 40), 'Số điện thoại không hợp lệ.');
  if (dob !== undefined) {
    requireData(typeof dob === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dob), 'Ngày sinh không hợp lệ.');
    if (writing) parseDateOnly(dob);
  }
  return { name, ...(phone === undefined ? {} : { phone }), ...(dob === undefined ? {} : { dob }) };
}

function settingsFields(data: RepositoryRecords['settings']) {
  const { shopName, billTheme, categoryOrder, defaultsVersion } = data;
  label(shopName);
  requireData(themes.includes(billTheme), 'Mẫu hóa đơn không hợp lệ.');
  boundedList(categoryOrder, 0, schemaLimits.categoryOrder, 'Thứ tự danh mục');
  for (const id of categoryOrder) validateId(id, 'ID danh mục');
  distinct(categoryOrder, 'Thứ tự danh mục');
  requireData(defaultsVersion === undefined || (Number.isSafeInteger(defaultsVersion) && defaultsVersion > 0),
    'Phiên bản dữ liệu mẫu không hợp lệ.');
  return { shopName, billTheme, categoryOrder: [...categoryOrder],
    ...(defaultsVersion === undefined ? {} : { defaultsVersion }) };
}

function categoryFields(data: RepositoryRecords['categories']) {
  label(data.name);
  return { name: data.name };
}

type FirestoreFields = {
  bills: ReturnType<typeof saleFields> & { date: Timestamp; sourceBookingId?: string };
  bookings: ReturnType<typeof saleFields> & { date: Timestamp };
  customers: ReturnType<typeof customerFields>;
  services: ReturnType<typeof serviceFields>;
  categories: ReturnType<typeof categoryFields>;
  settings: ReturnType<typeof settingsFields>;
};

export const encode: { [G in Group]: (data: RepositoryRecords[G], writing?: boolean, maxRows?: number) => FirestoreFields[G] } = {
  bills(data, writing = true, maxRows) {
    const { sourceBookingId } = data;
    if (sourceBookingId !== undefined) validateId(sourceBookingId, 'ID lịch nguồn');
    return { ...saleFields(data, writing, maxRows), date: Timestamp.fromDate(parseInstant(data.date)),
      ...(sourceBookingId === undefined ? {} : { sourceBookingId }) };
  },
  bookings: (data, writing = true, maxRows) => ({ ...saleFields(data, writing, maxRows), date: Timestamp.fromDate(parseInstant(data.date)) }),
  customers: (data, writing = true) => customerFields(data, writing),
  services: (data, writing = true, maxRows) => serviceFields(data, writing, maxRows),
  categories: categoryFields,
  settings: settingsFields,
};

function iso(value: unknown): string {
  requireData(value instanceof Timestamp, 'Firestore thiếu timestamp hợp lệ.');
  return value.toDate().toISOString();
}

export function decode<G extends Group>(group: G, id: string, raw: DocumentData): RecordState<G> {
  validateId(id);
  requireData(group !== 'settings' || id === 'shop', 'Đường dẫn cài đặt không hợp lệ.');
  requireData(raw.schemaVersion === 1 && Number.isSafeInteger(raw.revision) && raw.revision > 0,
    'Phiên bản document Firestore không hợp lệ.');
  validateId(raw.createOperationId, 'Mã tạo document');
  const version: Version = { revision: raw.revision, createOperationId: raw.createOperationId };
  const input = { ...raw, id } as RepositoryRecords[G];
  const fields = group === 'bills' || group === 'bookings'
    ? { ...input, date: iso(raw.date) } : input;
  const normalized = { ...encode[group](fields, false), id };
  const data = (group === 'bills' || group === 'bookings'
    ? { ...normalized, date: iso(raw.date), ...(group === 'bookings' ? { createdAt: iso(raw.bookingCreatedAt) } : {}) }
    : normalized) as unknown as RepositoryRecords[G];
  return { data, version, createdAt: iso(raw.createdAtServer), updatedAt: iso(raw.updatedAt) };
}

export function sameFields(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a instanceof Timestamp) return b instanceof Timestamp && a.isEqual(b);
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((value, i) => sameFields(value, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(b) && !(b instanceof Timestamp)) {
    const left = Object.entries(a);
    return left.length === Object.keys(b).length
      && left.every(([key, value]) => Object.prototype.hasOwnProperty.call(b, key)
        && sameFields(value, (b as Record<string, unknown>)[key]));
  }
  return false;
}
