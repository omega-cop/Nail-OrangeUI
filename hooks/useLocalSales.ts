import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { Bill, Booking } from '../types';
import { accountStorageKey } from '../lib/accountStorage';
import { convertLocalSale, readLocalSales, writeLocalSales, type LocalSales } from '../lib/data/localSales';

function read(uid: string): LocalSales {
  try {
    return readLocalSales(localStorage, uid);
  } catch (error) {
    console.error('Error reading local sales', error);
    return { bills: [], bookings: [] };
  }
}

export function useLocalSales(uid: string) {
  const [sales, setSales] = useState(() => read(uid));
  const session = useRef(0);

  useLayoutEffect(() => {
    const keys = (['nailSpaSales', 'nailSpaBills', 'nailSpaBookings'] as const).map(key => accountStorageKey(uid, key));
    const update = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === null || keys.includes(event.key))) setSales(read(uid));
    };
    window.addEventListener('storage', update);
    setSales(read(uid));
    return () => {
      session.current++;
      window.removeEventListener('storage', update);
    };
  }, [uid]);

  const write = useCallback(async <T,>(change: (previous: LocalSales) => { next?: LocalSales; result: T }) => {
    const generation = session.current;
    try {
      if (!navigator.locks) throw new Error('Local sales locking unavailable');
      return await writeLocalSales(localStorage, navigator.locks, uid, previous => {
        if (generation !== session.current) throw new Error('Local sales session ended');
        return change(previous);
      });
    } catch (error) {
      console.error('Error saving local sales', error);
      return false as const;
    } finally {
      if (generation === session.current) setSales(read(uid));
    }
  }, [uid]);

  const update = (change: (previous: LocalSales) => LocalSales) =>
    write(previous => ({ next: change(previous), result: true as const }));

  return {
    ...sales,
    addBill: (draft: Omit<Bill, 'id'>) => write(previous => {
      const bill = { ...draft, id: new Date().toISOString() + Math.random().toString(36).slice(2, 11) };
      return { next: { ...previous, bills: [bill, ...previous.bills] }, result: bill };
    }),
    updateBill: (bill: Bill) => update(previous => ({ ...previous,
      bills: previous.bills.map(row => row.id === bill.id ? bill : row) })),
    deleteBill: (id: string) => update(previous => ({ ...previous,
      bills: previous.bills.filter(row => row.id !== id) })),
    addBooking: (draft: Omit<Booking, 'id'>) => update(previous => {
      const createdAt = new Date().toISOString();
      const booking = { ...draft, id: 'booking-' + createdAt + Math.random().toString(36).slice(2, 11), createdAt };
      return { ...previous, bookings: [booking, ...previous.bookings] };
    }),
    updateBooking: (booking: Booking) => update(previous => ({ ...previous,
      bookings: previous.bookings.map(row => row.id === booking.id ? booking : row) })),
    deleteBooking: (id: string) => update(previous => ({ ...previous,
      bookings: previous.bookings.filter(row => row.id !== id) })),
    convertBooking: (source: Booking, draft: Bill) => write(previous => convertLocalSale(previous, source, draft)),
  };
}
