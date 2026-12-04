import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { firebaseApp, usingDataEmulator } from '../lib/firebase';
import { getSignedInFirestoreEmulator } from '../lib/firestore';
import { openDevV2Repository, openV2Repository, type FirestoreV2Repository, type Workspace } from '../lib/data/firestoreRepositoryV2';
import { RepositoryError } from '../lib/data/repository';
import type { Bill, Booking, Customer, PredefinedService, ServiceCategory, ServiceItem } from '../types';

const empty: Workspace = { bills: [], bookings: [], customers: [], services: [], categories: null, settings: null };
export type ActionResult = void | boolean | Promise<void | boolean>;
type Group = 'bills' | 'bookings' | 'customers' | 'services';

type Attempt = { id: string; operation: string; payload: string };

function message(error: unknown) {
  return error instanceof RepositoryError ? error.message : 'Không thể hoàn tất thao tác Firestore.';
}

function upsert<T extends { data: { id: string } }>(rows: T[], id: string, record: T | null) {
  const next = rows.filter(row => row.data.id !== id);
  return record ? [...next, record] : next;
}

export function useCloudWorkspace() {
  const [workspace, setWorkspace] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const repository = useRef<FirestoreV2Repository | null>(null);
  const session = useRef(0);
  const lock = useRef(false);
  const attempts = useRef(new Map<string, Attempt>());

  const load = useCallback(async (active: FirestoreV2Repository, generation: number) => {
    try {
      const data = await active.workspace('services');
      if (generation === session.current) { setWorkspace(data); setReady(true); }
    } catch (reason) {
      if (generation === session.current) setError(message(reason));
    } finally {
      if (generation === session.current) setLoading(false);
    }
  }, []);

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
      await load(ready, generation);
    } catch (reason) {
      if (generation === session.current) { setError(message(reason)); setLoading(false); }
    }
  }, [load]);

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

  const run = async (write: (repo: FirestoreV2Repository) => Promise<() => Promise<void>>) => {
    const repo = repository.current;
    if (!repo || lock.current || loading) return false;
    const generation = session.current;
    lock.current = true;
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const afterCommit = await write(repo);
      if (generation !== session.current) return false;
      setSaved(true);
      try {
        await afterCommit();
      } catch (reason) {
        if (generation === session.current) setError('Server đã lưu. Hãy tải lại dữ liệu. ' + message(reason));
      }
      return generation === session.current;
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
      return value;
    } catch (reason) {
      const code = reason instanceof RepositoryError ? reason.code : '';
      if (code !== 'outcome-unknown' && code !== 'unavailable') attempts.current.delete(scope);
      throw reason;
    }
  }

  function changed<G extends Group>(repo: FirestoreV2Repository, group: G, id: string) {
    const generation = session.current;
    return async () => {
      const row = await repo.readOne(group, id);
      if (generation !== session.current) return;
      setWorkspace(previous => ({
        ...previous,
        [group]: upsert(previous[group] as { data: { id: string } }[], id, row),
      }));
    };
  }

  function saveSale(group: 'bills' | 'bookings', input: Bill | Omit<Bill, 'id'> | Booking | Omit<Booking, 'id'>) {
    return run(async repo => {
      const { id, createdAt, ...raw } = input as Booking;
      const data = { ...raw };
      const old = workspace[group].find(row => row.data.id === id);
      if (id && !old) throw new RepositoryError('conflict', 'Hóa đơn hoặc lịch đã thay đổi. Hãy tải lại.');
      if (old && !data.items.length) data.items = (await repo.detail(group, old)).items;
      const saved = await withTicket(group + ':' + (id || 'new'), id || undefined, data,
        attempt => repo.saveSale(group, attempt.id, data, old?.version ?? null, attempt.operation));
      return changed(repo, group, saved.id);
    });
  }

  function saveService(input: PredefinedService | Omit<PredefinedService, 'id'>) {
    return run(async repo => {
      const { id, categoryId, ...fields } = input as PredefinedService;
      const data = { ...fields, categoryId: categoryId || undefined };
      const prior = workspace.services.find(row => row.data.id === id);
      if (id && !prior) throw new RepositoryError('conflict', 'Dịch vụ đã thay đổi. Hãy tải lại.');
      const saved = await withTicket('services:' + (id || 'new'), id || undefined, data,
        attempt => repo.saveService(attempt.id, data, prior?.version ?? null, attempt.operation));
      return changed(repo, 'services', saved.id);
    });
  }

  function saveCustomer(input: Customer | Omit<Customer, 'id'>) {
    return run(async repo => {
      const { id, name, phone, dob } = input as Customer;
      const data = { name, phone: phone || undefined, dob: dob || undefined };
      const prior = workspace.customers.find(row => row.data.id === id);
      if (id && !prior) throw new RepositoryError('conflict', 'Khách hàng đã thay đổi. Hãy tải lại.');
      const saved = await withTicket('customers:' + (id || 'new'), id || undefined, data,
        attempt => repo.saveCustomer(attempt.id, data, prior?.version ?? null, attempt.operation));
      return changed(repo, 'customers', saved.id);
    });
  }

  const shop = workspace.settings?.data ?? { shopName: 'Nail Spa', billTheme: 'default' };
  function saveSettings(next: Partial<typeof shop>) {
    return run(async repo => {
      const data = { ...shop, ...next };
      await withTicket('settings', 'shop', data,
        attempt => repo.saveSettings(data, workspace.settings?.version ?? null, attempt.operation));
      const generation = session.current;
      return async () => {
        const settings = await repo.readOne('settings', 'shop');
        if (generation === session.current) setWorkspace(previous => ({ ...previous, settings }));
      };
    });
  }

  function categories(mode: 'add' | 'remove' | 'rename' | 'order', input: string | ServiceCategory | ServiceCategory[]) {
    return run(async repo => {
      const prior = workspace.categories;
      const all = prior?.data ?? [];
      await withTicket('categories', undefined, [mode, input], attempt => {
        const subject = mode === 'add' ? attempt.id : mode === 'rename' ? (input as ServiceCategory).id
          : mode === 'remove' ? input as string : 'order';
        const rows = mode === 'order' ? input as ServiceCategory[]
          : mode === 'add' ? [...all, { id: subject, name: input as string }]
            : mode === 'remove' ? all.filter(row => row.id !== subject)
              : all.map(row => row.id === subject ? input as ServiceCategory : row);
        return repo.saveCategories(rows, prior, mode, subject, attempt.operation);
      });
      const generation = session.current;
      return async () => {
        const categories = await repo.readOne('categories', 'catalog');
        if (generation === session.current) setWorkspace(previous => ({ ...previous, categories }));
      };
    });
  }

  function remove(group: Group, id: string) {
    return run(async repo => {
      const prior = workspace[group].find(row => row.data.id === id);
      if (!prior) throw new RepositoryError('conflict', 'Bản ghi đã thay đổi. Hãy tải lại.');
      await repo.remove(group, id, prior.version);
      const generation = session.current;
      return async () => {
        if (generation !== session.current) return;
        setWorkspace(previous => ({ ...previous, [group]: previous[group].filter(row => row.data.id !== id) }));
      };
    });
  }

  function convert(id: string) {
    return run(async repo => {
      const prior = workspace.bookings.find(row => row.data.id === id);
      if (!prior) throw new RepositoryError('conflict', 'Lịch hẹn đã thay đổi. Hãy tải lại.');
      const target = await repo.convertBooking(id, prior.version);
      const generation = session.current;
      return async () => {
        const bill = await repo.readOne('bills', target);
        if (generation !== session.current) return;
        setWorkspace(previous => ({
          ...previous, bookings: previous.bookings.filter(row => row.data.id !== id), bills: upsert(previous.bills, target, bill),
        }));
      };
    });
  }

  async function detail(group: 'bills' | 'bookings', id: string) {
    const generation = session.current;
    const row = workspace[group].find(item => item.data.id === id);
    if (!row || !repository.current) return null;
    setLoading(true);
    try {
      const result = await repository.current.detail(group, row);
      return generation === session.current ? result : null;
    } catch (reason) {
      if (generation === session.current) setError(message(reason));
      return null;
    } finally {
      if (generation === session.current) setLoading(false);
    }
  }

  const previews = useCallback(async (group: 'bills' | 'bookings', ids: string[]): Promise<Map<string, ServiceItem[]>> => {
    const generation = session.current;
    if (!repository.current) return new Map();
    try {
      const rows = workspace[group].filter(row => ids.includes(row.data.id));
      const result = await repository.current.previews(rows);
      return generation === session.current ? result : new Map();
    } catch (reason) {
      if (generation === session.current) setError(message(reason));
      return new Map();
    }
  }, [workspace.bills, workspace.bookings]);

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
  const bookings = useMemo(() => workspace.bookings.map(row => ({ ...row.data, items: [] })), [workspace.bookings]);
  const services = useMemo(() => workspace.services.map(row => row.data), [workspace.services]);
  const customers = useMemo(() => workspace.customers.map(row => row.data), [workspace.customers]);
  const categoryRows = useMemo(() => workspace.categories?.data ?? [], [workspace.categories]);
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
    ready, loading, saving, error, saved, reload, convert, detail, exportSnapshot, previews,
  };
}
