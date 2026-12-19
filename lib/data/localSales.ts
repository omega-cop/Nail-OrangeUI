import type { Bill, Booking } from '../../types.ts';
import { accountStorageKey } from '../accountStorage.ts';
import { convertedBillId } from './bookingConversion.ts';

export type LocalSales = { bills: Bill[]; bookings: Booking[] };
type SalesStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function readLocalSales(storage: SalesStorage, uid: string): LocalSales {
  const stored = storage.getItem(accountStorageKey(uid, 'nailSpaSales'));
  const sales: LocalSales = stored === null ? {
    bills: JSON.parse(storage.getItem(accountStorageKey(uid, 'nailSpaBills')) ?? '[]'),
    bookings: JSON.parse(storage.getItem(accountStorageKey(uid, 'nailSpaBookings')) ?? '[]'),
  } : JSON.parse(stored);
  if (!Array.isArray(sales.bills) || !Array.isArray(sales.bookings)) throw new Error('Invalid local sales');
  return sales;
}

// All sale writes use the same account lock and re-read the snapshot inside it.
export function writeLocalSales<T>(storage: SalesStorage, locks: Pick<LockManager, 'request'>,
  uid: string, change: (sales: LocalSales) => { next?: LocalSales; result: T }): Promise<T> {
  const key = accountStorageKey(uid, 'nailSpaSales');
  return locks.request(key, () => {
    const { next, result } = change(readLocalSales(storage, uid));
    if (next) storage.setItem(key, JSON.stringify(next));
    return result;
  });
}

export type LocalConversionResult = { status: 'created'; bill: Bill } | { status: 'already-completed' | 'conflict' };

export function convertLocalSale(sales: LocalSales, source: Booking, draft: Bill):
  { next?: LocalSales; result: LocalConversionResult } {
  const id = convertedBillId(source.id);
  const booking = sales.bookings.find(row => row.id === source.id);
  const existing = sales.bills.some(row => row.id === id);
  if (!booking || existing || JSON.stringify(booking) !== JSON.stringify(source)) {
    return { result: { status: !booking && existing ? 'already-completed' : 'conflict' } };
  }
  const bill = { ...draft, id };
  return {
    next: { bills: [bill, ...sales.bills], bookings: sales.bookings.filter(row => row.id !== source.id) },
    result: { status: 'created', bill },
  };
}
