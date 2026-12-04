import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { firebaseApp, usingDataEmulator } from '../lib/firebase';
import { getSignedInFirestoreEmulator } from '../lib/firestore';
import { openDevV2Repository, openV2Repository, type FirestoreV2Repository, type Revision } from '../lib/data/firestoreRepositoryV2';
import { RepositoryError } from '../lib/data/repository';
import { observedVersion, withObservedVersion } from '../lib/data/observedVersion';
import { useRealtimeWorkspace } from './useRealtimeWorkspace';
import type { Bill, Booking, Customer, PredefinedService, ServiceCategory, View } from '../types';

export type ActionResult = void | boolean | Promise<void | boolean>;
type Group = 'bills' | 'bookings' | 'customers' | 'services';

type Attempt = { id: string; operation: string; payload: string };

function message(error: unknown) {
  return error instanceof RepositoryError ? error.message : 'Không thể hoàn tất thao tác Firestore.';
}

export function useCloudWorkspace() {
  const [realtimeRepository, setRealtimeRepository] = useState<FirestoreV2Repository | null>(null);
  const [view, setView] = useState<View>('dashboard');
  const [month, setMonth] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const repository = useRef<FirestoreV2Repository | null>(null);
  const session = useRef(0);
  const lock = useRef(false);
  const attempts = useRef(new Map<string, Attempt>());
  const reportError = useCallback((reason: unknown) => setError(message(reason)), []);
  const workspace = useRealtimeWorkspace(realtimeRepository, view, month, refresh, reportError);

  const reload = useCallback(async () => {
    if (lock.current) return;
    setError('');
    setLoading(true);
    const generation = session.current;
    try {
      const auth = getAuth(firebaseApp);
      const ready = repository.current ?? await (usingDataEmulator
        ? openV2Repository(getSignedInFirestoreEmulator(firebaseApp), auth)
        : openDevV2Repository(auth));
      if (generation !== session.current) { ready.close(); return; }
      repository.current = ready;
      setRealtimeRepository(ready);
      setRefresh(value => value + 1);
    } catch (reason) {
      if (generation === session.current) setError(message(reason));
    } finally {
      if (generation === session.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    session.current++;
    void reload();
    return () => {
      session.current++;
      repository.current?.close();
      repository.current = null;
      attempts.current.clear();
    };
  }, [reload]);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 4000);
    return () => clearTimeout(timer);
  }, [saved]);

  const run = async (write: (repo: FirestoreV2Repository) => Promise<void>) => {
    const repo = repository.current;
    if (!repo || lock.current || loading) return false;
    const generation = session.current;
    lock.current = true;
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await write(repo);
      if (generation !== session.current) return false;
      setSaved(true);
      return true;
    } catch (reason) {
      if (generation === session.current) setError(message(reason));
      return false;
    } finally {
      if (generation === session.current) {
        lock.current = false;
        setSaving(false);
      }
    }
  };

  function ticket(scope: string, id: string | undefined, input: unknown) {
    const payload = JSON.stringify(input);
    const existing = attempts.current.get(scope);
    if (existing) {
      if (existing.payload !== payload) {
        throw new RepositoryError('outcome-unknown', 'Hãy thử lại cùng bản nhập trước khi gửi nội dung khác.');
      }
      return existing;
    }
    const value = { id: id ?? crypto.randomUUID(), operation: crypto.randomUUID(), payload };
    attempts.current.set(scope, value);
    return value;
  }

  async function withTicket(
    scope: string, id: string | undefined, input: unknown, save: (value: Attempt) => Promise<void>,
  ) {
    const value = ticket(scope, id, input);
    try {
      await save(value);
      attempts.current.delete(scope);
    } catch (reason) {
      const code = reason instanceof RepositoryError ? reason.code : '';
      if (code !== 'outcome-unknown' && code !== 'unavailable') attempts.current.delete(scope);
      throw reason;
    }
  }

  function saveSale(group: 'bills' | 'bookings', input: Bill | Omit<Bill, 'id'> | Booking | Omit<Booking, 'id'>) {
    return run(async repo => {
      const { id, createdAt, ...raw } = input as Booking;
      const data = { ...raw };
      const old = id ? workspace[group].find(row => row.data.id === id) ?? await repo.readOne(group, id) : null;
      const expected = observedVersion(input) ?? old?.version ?? null;
      if (id && !old) throw new RepositoryError('conflict', 'Hóa đơn hoặc lịch đã thay đổi. Hãy tải lại.');
      if (old && !data.items.length) {
        if (expected && (old.version.revision !== expected.revision || old.version.createOperationId !== expected.createOperationId)) {
          throw new RepositoryError('conflict', 'Lịch đã thay đổi. Hãy mở lại bản ghi.');
        }
        data.items = (await repo.detail(group, old)).items;
      }
      await withTicket(group + ':' + (id || 'new'), id || undefined, data,
        attempt => repo.saveSale(group, attempt.id, data, expected, attempt.operation));
    });
  }

  function saveService(input: PredefinedService | Omit<PredefinedService, 'id'>) {
    return run(async repo => {
      const { id, categoryId, ...fields } = input as PredefinedService;
      const data = { ...fields, categoryId: categoryId || undefined };
      const prior = workspace.services.find(row => row.data.id === id);
      if (id && !prior) throw new RepositoryError('conflict', 'Dịch vụ đã thay đổi. Hãy tải lại.');
      await withTicket('services:' + (id || 'new'), id || undefined, data,
        attempt => repo.saveService(attempt.id, data, observedVersion(input) ?? prior?.version ?? null, attempt.operation));
    });
  }

  function saveCustomer(input: Customer | Omit<Customer, 'id'>) {
    return run(async repo => {
      const { id, name, phone, dob } = input as Customer;
      const data = { name, phone: phone || undefined, dob: dob || undefined };
      const prior = workspace.customers.find(row => row.data.id === id);
      if (id && !prior) throw new RepositoryError('conflict', 'Khách hàng đã thay đổi. Hãy tải lại.');
      await withTicket('customers:' + (id || 'new'), id || undefined, data,
        attempt => repo.saveCustomer(attempt.id, data, observedVersion(input) ?? prior?.version ?? null, attempt.operation));
    });
  }

  const shop = workspace.settings?.data ?? { shopName: 'Nail Spa', billTheme: 'default' };
  function saveSettings(next: Partial<typeof shop>, expected?: Revision | null) {
    return run(async repo => {
      const data = { ...shop, ...next };
      await withTicket('settings', 'shop', data,
        attempt => repo.saveSettings(data, expected === undefined ? workspace.settings?.version ?? null : expected, attempt.operation));
    });
  }

  function categories(mode: 'add' | 'remove' | 'rename' | 'order', input: string | ServiceCategory | ServiceCategory[], expected?: Revision) {
    return run(async repo => {
      const prior = workspace.categories;
      const all = prior?.data ?? [];
      const observed = expected ?? (typeof input === 'string' ? undefined
        : Array.isArray(input) ? input[0] && observedVersion(input[0]) : observedVersion(input));
      if (observed && (observed.revision !== prior?.version.revision || observed.createOperationId !== prior.version.createOperationId)) {
        throw new RepositoryError('conflict', 'Danh mục đã thay đổi. Hãy kiểm tra danh sách mới.');
      }
      await withTicket('categories', undefined, [mode, input], attempt => {
        const subject = mode === 'add' ? attempt.id : mode === 'rename' ? (input as ServiceCategory).id
          : mode === 'remove' ? input as string : 'order';
        const rows = mode === 'order' ? input as ServiceCategory[]
          : mode === 'add' ? [...all, { id: subject, name: input as string }]
            : mode === 'remove' ? all.filter(row => row.id !== subject)
              : all.map(row => row.id === subject ? input as ServiceCategory : row);
        return repo.saveCategories(rows, prior, mode, subject, attempt.operation);
      });
    });
  }

  function remove(group: Group, id: string, expected?: Revision) {
    return run(async repo => {
      const version = expected ?? workspace[group].find(row => row.data.id === id)?.version;
      if (!version) throw new RepositoryError('conflict', 'Bản ghi đã thay đổi. Hãy tải lại.');
      await repo.remove(group, id, version);
    });
  }

  function convert(id: string, expected?: Revision) {
    return run(async repo => {
      const version = expected ?? workspace.bookings.find(row => row.data.id === id)?.version;
      if (!version) throw new RepositoryError('conflict', 'Lịch hẹn đã thay đổi. Hãy tải lại.');
      await repo.convertBooking(id, version);
    });
  }

  async function detail(group: 'bills' | 'bookings', id: string) {
    const generation = session.current;
    const repo = repository.current;
    if (!repo) return null;
    setLoading(true);
    try {
      const row = workspace[group].find(item => item.data.id === id) ?? await repo.readOne(group, id);
      if (!row) return null;
      const result = await repo.detail(group, row);
      return generation === session.current ? withObservedVersion(result, row.version) : null;
    } catch (reason) {
      if (generation === session.current) setError(message(reason));
      return null;
    } finally {
      if (generation === session.current) setLoading(false);
    }
  }

  async function exportSnapshot() {
    const generation = session.current;
    if (!repository.current || lock.current || loading) return null;
    lock.current = true;
    setLoading(true);
    try {
      setError('');
      const data = await repository.current.exportSnapshot();
      return generation === session.current ? data : null;
    } catch (reason) {
      if (generation === session.current) setError(message(reason));
      return null;
    } finally {
      if (generation === session.current) { lock.current = false; setLoading(false); }
    }
  }

  const bills = useMemo(() => workspace.bills.map(row => ({ ...row.data, items: [] })), [workspace.bills]);
  const bookings = useMemo(() => workspace.bookings.map(row => withObservedVersion({ ...row.data, items: [] }, row.version)),
    [workspace.bookings]);
  const dueBookings = useMemo(() => workspace.due.map(row => withObservedVersion({ ...row.data, items: [] }, row.version)), [workspace.due]);
  const services = useMemo(() => workspace.services.map(row => withObservedVersion(row.data, row.version)), [workspace.services]);
  const customers = useMemo(() => workspace.customers.map(row => withObservedVersion(row.data, row.version)), [workspace.customers]);
  const categoryRows = useMemo(() => workspace.categories?.data.map(row => withObservedVersion(row,
    workspace.categories?.version)) ?? [], [workspace.categories]);
  return {
    data: {
      bills, bookings, services, customers, categories: categoryRows,
      addBill: (bill: Omit<Bill, 'id'>) => saveSale('bills', bill), updateBill: (bill: Bill) => saveSale('bills', bill),
      deleteBill: (id: string) => remove('bills', id),
      addBooking: (booking: Omit<Booking, 'id'>) => saveSale('bookings', booking),
      updateBooking: (booking: Booking) => saveSale('bookings', booking), deleteBooking: (id: string) => remove('bookings', id),
      addCustomer: saveCustomer, updateCustomer: saveCustomer, deleteCustomer: (id: string) => remove('customers', id),
      addService: saveService, updateService: saveService, deleteService: (id: string) => remove('services', id),
      addCategory: (name: string) => categories('add', name), updateCategory: (row: ServiceCategory) => categories('rename', row),
      deleteCategory: (id: string) => categories('remove', id), reorderCategories: (rows: ServiceCategory[]) => categories('order', rows),
      ...shop, updateShopName: (shopName: string) => saveSettings({ shopName }),
      updateBillTheme: (billTheme: string) => saveSettings({ billTheme }),
    },
    ready: realtimeRepository !== null, loading, viewLoading: workspace.loading, saving, error, saved, reload, convert, detail, exportSnapshot,
    realtimeRepository, setView, setMonth, refresh, reportError, dueBookings, dueReady: workspace.dueReady, offline: workspace.offline,
    removeRecord: remove, removeCategory: (id: string, expected?: Revision) => categories('remove', id, expected),
    saveSettings, settingsVersion: workspace.settings?.version ?? null,
  };
}
