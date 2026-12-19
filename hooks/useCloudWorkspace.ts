import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { firebaseApp, iphoneEmulatorOrigin, usingDataEmulator, usingProduction } from '../lib/firebase';
import { getSignedInFirestoreEmulator } from '../lib/firestore';
import { openDevV2Repository, openProdV2Repository, openV2Repository, type FirestoreV2Repository, type Revision, type WriteAttempt } from '../lib/data/firestoreRepositoryV2';
import { RepositoryError, type RepositoryErrorCode } from '../lib/data/repository';
import { convertedBillId } from '../lib/data/bookingConversion';
import { conversionTicket } from '../lib/data/conversionTicket';
import { observedVersion, withObservedVersion } from '../lib/data/observedVersion';
import { useRealtimeWorkspace } from './useRealtimeWorkspace';
import { SessionDraftContext, useSessionDraft } from './useSessionDraft';
import { useUpdateBlocker } from '../lib/pwaUpdate';
import { hintBookingPush, pushDevEnabled } from '../lib/pushDev';
import { formatCurrency, formatSpecificDateTime } from '../utils/dateUtils';
import type { Bill, Booking, Customer, PredefinedService, ServiceCategory, ServiceItem, View } from '../types';

export type ActionResult = void | boolean | Promise<void | boolean>;
type Group = 'bills' | 'bookings' | 'customers' | 'services';
type ConflictTarget = { group: Group | 'categories' | 'settings'; id: string };

type ConversionReceipt = { bill: Bill | null };
type Attempt = WriteAttempt & {
  id: string; operation: string; payload: string;
  send: (repo: FirestoreV2Repository, attempt: Attempt) => Promise<unknown>;
  state: 'ready' | 'unknown' | 'confirmed';
  retryFromBanner: boolean;
  drafts: symbol[];
  target?: ConflictTarget;
  conversion?: { bill: Bill; ticket: Awaited<ReturnType<typeof conversionTicket>> };
};

function message(error: unknown) {
  return error instanceof RepositoryError ? error.message : 'Không thể hoàn tất thao tác Firestore.';
}

async function currentRecord(repo: FirestoreV2Repository, { group, id }: ConflictTarget): Promise<string[]> {
  const missing = ['Bản ghi đã bị xóa. Bản nháp vẫn còn trong phiên này.'];
  if (group === 'bills' || group === 'bookings') {
    const header = await repo.readOne(group, id);
    if (!header) return missing;
    const sale = await repo.detail(group, header);
    return [sale.customerName, formatSpecificDateTime(sale.date),
      ...sale.items.map(item => `${item.name} × ${item.quantity} · ${formatCurrency(item.price)}`),
      `Tổng tiền: ${formatCurrency(sale.total)}`, ...('note' in sale && sale.note ? [`Ghi chú: ${sale.note}`] : [])];
  }
  if (group === 'services') {
    const row = await repo.readOne(group, id);
    if (!row) return missing;
    return [row.data.name, ...(row.data.priceType === 'variable'
      ? (row.data.variants ?? []).map(option => `${option.name} · ${formatCurrency(option.price)}`)
      : [formatCurrency(row.data.price)])];
  }
  if (group === 'customers') {
    const row = await repo.readOne(group, id);
    if (!row) return missing;
    return [row.data.name, row.data.phone || 'Chưa có số điện thoại', row.data.dob || 'Chưa có ngày sinh'];
  }
  if (group === 'categories') {
    const row = await repo.readOne(group, id);
    return row?.data.length ? row.data.map(category => category.name) : ['Danh mục hiện đang trống.'];
  }
  const row = await repo.readOne('settings', id);
  return row ? [row.data.shopName, `Mẫu hóa đơn: ${row.data.billTheme}`] : ['Cài đặt hiện đang trống.'];
}

export function useCloudWorkspace(uid: string, sessionLocked: boolean) {
  const auth = getAuth(firebaseApp);
  const [realtimeRepository, setRealtimeRepository] = useState<FirestoreV2Repository | null>(null);
  const [view, setView] = useState<View>('dashboard');
  const [month, setMonth] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [writeFailure, setWriteFailure] = useState<{ code: RepositoryErrorCode; text: string }>();
  const [conflictTarget, setConflictTarget] = useState<ConflictTarget>();
  const [conflictPreview, setConflictPreview] = useState<string[]>();
  const [saved, setSaved] = useState(false);
  const repository = useRef<FirestoreV2Repository | null>(null);
  const session = useRef(0);
  const lock = useRef(false);
  const attempts = useRef(new Map<string, Attempt>());
  const draftContext = useContext(SessionDraftContext);
  const accessible = useRef(false);
  useLayoutEffect(() => {
    accessible.current = !sessionLocked;
    return () => { accessible.current = false; };
  }, [sessionLocked]);
  const matchesAccount = () => auth.currentUser?.uid === uid;
  const reportError = useCallback((reason: unknown) => setError(message(reason)), []);
  const workspace = useRealtimeWorkspace(realtimeRepository, view, month, refresh, reportError);
  const [connection, setConnection] = useState<'checking' | 'connected' | 'unavailable'>('checking');
  useEffect(() => {
    if (workspace.serverReady) setConnection('connected');
  }, [workspace.serverReady]);

  useEffect(() => {
    if (!realtimeRepository || sessionLocked) return;
    let active = true;
    let pending = false;
    let again = false;
    const check = async () => {
      if (document.visibilityState === 'hidden' || realtimeRepository.isClosed) return;
      if (pending) { again = true; return; }
      pending = true;
      setConnection('checking');
      try {
        await realtimeRepository.confirmConnection();
        if (active) setConnection('connected');
      } catch {
        if (active) setConnection('unavailable');
      } finally {
        pending = false;
        if (active && again) { again = false; void check(); }
      }
    };
    void check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
    };
  }, [realtimeRepository, sessionLocked, refresh]);

  const reload = useCallback(async () => {
    if (lock.current) return;
    setError('');
    setWriteFailure(undefined);
    setLoading(true);
    const generation = session.current;
    try {
      const openRepository = usingDataEmulator
        ? () => openV2Repository(getSignedInFirestoreEmulator(firebaseApp, iphoneEmulatorOrigin), auth)
        : usingProduction ? () => openProdV2Repository(auth) : () => openDevV2Repository(auth);
      const ready = repository.current?.isClosed === false ? repository.current : await openRepository();
      if (generation !== session.current || auth.currentUser?.uid !== uid) { ready.close(); return; }
      repository.current = ready;
      setRealtimeRepository(ready);
      setRefresh(value => value + 1);
    } catch (reason) {
      if (generation === session.current) setError(message(reason));
    } finally {
      if (generation === session.current) setLoading(false);
    }
  }, [auth, uid]);

  useLayoutEffect(() => {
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

  const run = async (write: (repo: FirestoreV2Repository) => Promise<void>, showSaved = true) => {
    const repo = repository.current;
    if (!repo || lock.current || loading || !accessible.current || !matchesAccount()) return false;
    const generation = session.current;
    lock.current = true;
    setSaving(true);
    setError('');
    setWriteFailure(undefined);
    setConflictTarget(undefined);
    setConflictPreview(undefined);
    setSaved(false);
    try {
      await write(repo);
      if (generation !== session.current || !matchesAccount()) return false;
      setSaved(showSaved);
      return accessible.current;
    } catch (reason) {
      if (generation === session.current && matchesAccount()) {
        setWriteFailure({ text: message(reason), code: reason instanceof RepositoryError ? reason.code : 'unexpected' });
      }
      return false;
    } finally {
      if (generation === session.current) {
        lock.current = false;
        setSaving(false);
      }
    }
  };

  async function send(repo: FirestoreV2Repository, scope: string, attempt: Attempt, keepReceipt = false) {
    try {
      if (attempt.state !== 'confirmed') {
        await attempt.send(repo, attempt);
        const account = auth.currentUser;
        if (pushDevEnabled && scope.startsWith('bookings:') && account?.uid === uid && matchesAccount()) {
          void hintBookingPush(account, attempt.id).catch(() => {});
        }
      }
      if (attempts.current.get(scope) !== attempt) return;
      if (keepReceipt || !accessible.current) attempt.state = 'confirmed';
      else attempts.current.delete(scope);
    } catch (reason) {
      const code = reason instanceof RepositoryError ? reason.code : '';
      if (code === 'outcome-unknown' || attempt.state === 'unknown' ||
          (attempt.publicationBase !== undefined && code !== 'conflict')) {
        attempt.state = 'unknown';
        throw new RepositoryError('outcome-unknown', 'Chưa rõ kết quả lưu. Hãy đối chiếu lần lưu này.', reason);
      }
      if (attempts.current.get(scope) === attempt && matchesAccount()) {
        if (code !== 'unavailable') attempts.current.delete(scope);
        if (code === 'conflict') setConflictTarget(attempt.target);
      }
      throw reason;
    }
  }

  async function withTicket(repo: FirestoreV2Repository, scope: string, id: string | undefined,
    input: unknown, prepare: () => Attempt['send'] | Promise<Attempt['send']>, retryFromBanner = false,
    convertedBill?: Bill) {
    const payload = JSON.stringify(input);
    const group = scope.split(':', 1)[0] as ConflictTarget['group'];
    const target = group === 'categories' ? { group, id: 'catalog' } : id ? { group, id } : undefined;
    let attempt = attempts.current.get(scope);
    if (attempt && attempt.state !== 'unknown' && attempt.drafts.length &&
      !attempt.drafts.some(key => draftContext?.activeDrafts.has(key))) attempt = undefined;
    if (attempt?.payload !== payload) {
      if (attempt?.state === 'unknown') {
        throw new RepositoryError('outcome-unknown', 'Hãy đối chiếu lần lưu trước khi gửi nội dung mới.');
      }
      const generation = session.current;
      const drafts = [...(draftContext?.activeDrafts ?? [])];
      let action: Attempt['send'];
      try {
        action = await prepare();
      } catch (reason) {
        if (generation === session.current && matchesAccount() && reason instanceof RepositoryError && reason.code === 'conflict') {
          setConflictTarget(target);
        }
        throw reason;
      }
      const conversion = convertedBill ? {
        bill: convertedBill, ticket: await conversionTicket(sessionStorage, uid, JSON.stringify([scope, payload])),
      } : undefined;
      if (!accessible.current || !matchesAccount() || generation !== session.current) {
        throw new RepositoryError('session-ended', 'Cần kiểm tra phiên đăng nhập.');
      }
      attempt = { id: id ?? crypto.randomUUID(), operation: conversion?.ticket.operation ?? crypto.randomUUID(),
        payload, send: action, state: 'ready', retryFromBanner, drafts, target, conversion };
      attempts.current.set(scope, attempt);
    }
    await send(repo, scope, attempt);
    return attempt;
  }

  const unknown = [...attempts.current].find(([, attempt]) => attempt.state === 'unknown');
  useSessionDraft(saving || Boolean(unknown), false);
  useUpdateBlocker(() => lock.current || writeFailure?.code === 'conflict'
    || Array.from(attempts.current.values()).some(attempt => attempt.state !== 'confirmed'));
  function conversionReceipt(attempt: Attempt, recovered: boolean): ConversionReceipt {
    if (!attempt.conversion || (attempt.conversionReplay && !recovered)) return { bill: null };
    try {
      return { bill: attempt.conversion.ticket.acknowledge() ? attempt.conversion.bill : null };
    } catch {
      return { bill: null };
    }
  }

  async function retryUnknown() {
    if (!unknown) return;
    const [scope, attempt] = unknown;
    const confirmed = await run(repo => send(repo, scope, attempt, !attempt.retryFromBanner), !attempt.conversion);
    return confirmed && attempt.conversion ? conversionReceipt(attempt, true) : confirmed;
  }

  async function inspectConflict() {
    const repo = repository.current;
    const generation = session.current;
    if (!conflictTarget || !repo || lock.current || !accessible.current || !matchesAccount()) return;
    lock.current = true;
    setLoading(true);
    try {
      const preview = await currentRecord(repo, conflictTarget);
      if (generation === session.current && matchesAccount()) setConflictPreview(preview);
    } catch (reason) {
      if (generation === session.current && matchesAccount()) setConflictPreview([message(reason)]);
    } finally {
      if (generation === session.current) { lock.current = false; setLoading(false); }
    }
  }
  async function saveSale(group: 'bills' | 'bookings', input: Bill | Omit<Bill, 'id'> | Booking | Omit<Booking, 'id'>, showSaved = true) {
    let savedId = '';
    const confirmed = await run(async repo => {
      const { id, createdAt, ...raw } = input as Booking;
      const attempt = await withTicket(repo, group + ':' + (id || 'new'), id || undefined, raw, async () => {
        const data = structuredClone(raw);
        const old = id && (!observedVersion(input) || !data.items.length)
          ? workspace[group].find(row => row.data.id === id) ?? await repo.readOne(group, id) : null;
        const expected = observedVersion(input) ?? old?.version ?? null;
        if (id && !expected) throw new RepositoryError('conflict', 'Hóa đơn hoặc lịch đã thay đổi. Hãy mở lại bản ghi.');
        if (old && !data.items.length) {
          if (expected && (old.version.revision !== expected.revision || old.version.createOperationId !== expected.createOperationId)) {
            throw new RepositoryError('conflict', 'Lịch đã thay đổi. Hãy mở lại bản ghi.');
          }
          data.items = (await repo.detail(group, old)).items;
        }
        return (active, attempt) => active.saveSale(group, attempt.id, data, expected, attempt.operation, attempt);
      });
      savedId = attempt.id;
    }, showSaved);
    return confirmed ? savedId : false;
  }

  function saveService(input: PredefinedService | Omit<PredefinedService, 'id'>) {
    return run(async repo => {
      const { id, categoryId, ...fields } = input as PredefinedService;
      const data = structuredClone({ ...fields, categoryId: categoryId || undefined });
      await withTicket(repo, 'services:' + (id || 'new'), id || undefined, data, () => {
        const expected = observedVersion(input) ?? workspace.services.find(row => row.data.id === id)?.version ?? null;
        if (id && !expected) throw new RepositoryError('conflict', 'Dịch vụ đã thay đổi. Hãy mở lại bản ghi.');
        return (active, attempt) => active.saveService(attempt.id, data, expected, attempt.operation, attempt);
      });
    }, false);
  }

  function saveCustomer(input: Customer | Omit<Customer, 'id'>) {
    return run(async repo => {
      const { id, name, phone, dob } = input as Customer;
      const data = { name, phone: phone || undefined, dob: dob || undefined };
      await withTicket(repo, 'customers:' + (id || 'new'), id || undefined, data, () => {
        const expected = observedVersion(input) ?? workspace.customers.find(row => row.data.id === id)?.version ?? null;
        if (id && !expected) throw new RepositoryError('conflict', 'Khách hàng đã thay đổi. Hãy mở lại hồ sơ.');
        return (active, attempt) => active.saveCustomer(attempt.id, data, expected, attempt.operation, attempt);
      });
    }, false);
  }

  const shop = workspace.settings?.data ?? { shopName: 'Nail Spa', billTheme: 'default' };
  function saveSettings(next: Partial<typeof shop>, expected?: Revision | null) {
    return run(async repo => {
      const data = { ...shop, ...next };
      const original = expected === undefined ? workspace.settings?.version ?? null : expected;
      await withTicket(repo, 'settings', 'shop', next,
        () => (active, attempt) => active.saveSettings(data, original, attempt.operation, attempt));
    }, false);
  }

  function categories(mode: 'add' | 'remove' | 'rename' | 'order', input: string | ServiceCategory | ServiceCategory[], expected?: Revision) {
    return run(async repo => {
      const prior = workspace.categories;
      const all = prior?.data ?? [];
      const observed = expected ?? (typeof input === 'string' ? undefined
        : Array.isArray(input) ? input[0] && observedVersion(input[0]) : observedVersion(input));
      await withTicket(repo, 'categories', undefined, [mode, input], () => {
        if (observed && (observed.revision !== prior?.version.revision || observed.createOperationId !== prior.version.createOperationId)) {
          throw new RepositoryError('conflict', 'Danh mục đã thay đổi. Hãy kiểm tra danh sách mới.');
        }
        return (active, attempt) => {
          const subject = mode === 'add' ? attempt.id : mode === 'rename' ? (input as ServiceCategory).id
            : mode === 'remove' ? input as string : 'order';
          const rows = mode === 'order' ? input as ServiceCategory[]
            : mode === 'add' ? [...all, { id: subject, name: input as string }]
            : mode === 'remove' ? all.filter(row => row.id !== subject)
            : all.map(row => row.id === subject ? input as ServiceCategory : row);
          return active.saveCategories(rows, prior, mode, subject, attempt.operation, attempt);
        };
      }, mode === 'remove' || mode === 'order');
    }, false);
  }

  function remove(group: Group, id: string, expected?: Revision) {
    return run(async repo => {
      await withTicket(repo, group + ':delete:' + id, id, id, () => {
        const version = expected ?? workspace[group].find(row => row.data.id === id)?.version;
        if (!version) throw new RepositoryError('conflict', 'Bản ghi đã thay đổi. Hãy tải lại.');
        return (active, attempt) => active.remove(group, attempt.id, version, attempt);
      }, true);
    }, false);
  }

  async function convert(source: Booking, input: Bill): Promise<ConversionReceipt | false> {
    const { id: sourceId } = source;
    const { id: _id, ...draft } = input;
    const expected = observedVersion(source);
    const scope = 'bookings:convert:' + sourceId;
    const recovered = attempts.current.get(scope)?.state === 'unknown';
    const converted = { ...draft, id: convertedBillId(sourceId) };
    let attempt: Attempt | undefined;
    const confirmed = await run(async repo => {
      attempt = await withTicket(repo, scope, sourceId, { expected, draft }, () => {
        if (!expected) throw new RepositoryError('conflict', 'Lịch hẹn đã thay đổi. Hãy mở lại lịch hẹn.');
        return (active, ticket) => active.convertBooking(ticket.id, expected, ticket.operation, ticket, draft);
      }, true, converted);
    }, false);
    return confirmed && attempt ? conversionReceipt(attempt, recovered) : false;
  }

  async function detail(group: 'bills' | 'bookings', id: string) {
    const generation = session.current;
    const repo = repository.current;
    if (!repo || !accessible.current || !matchesAccount()) return null;
    setLoading(true);
    try {
      const row = workspace[group].find(item => item.data.id === id) ?? await repo.readOne(group, id);
      if (!row) {
        if (group === 'bookings' && generation === session.current && matchesAccount()) {
          setError('Lịch hẹn đã được xử lý hoặc đã bị xóa. Hãy tải lại danh sách lịch hẹn.');
        }
        return null;
      }
      const result = await repo.detail(group, row);
      return generation === session.current && accessible.current && matchesAccount() ? withObservedVersion(result, row.version) : null;
    } catch (reason) {
      if (generation === session.current) setError(message(reason));
      return null;
    } finally {
      if (generation === session.current) setLoading(false);
    }
  }

  async function exportSnapshot() {
    const generation = session.current;
    if (!repository.current || lock.current || loading || !accessible.current || !matchesAccount()) return null;
    lock.current = true;
    setLoading(true);
    try {
      setError('');
      const data = await repository.current.exportSnapshot();
      return generation === session.current && accessible.current && matchesAccount() ? data : null;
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
  const todayBookings = useMemo(() => workspace.todayBookings.map(row =>
    withObservedVersion({ ...row.data, items: [] }, row.version)), [workspace.todayBookings]);
  const [todayPreview, setTodayPreview] = useState<{
    repo: FirestoreV2Repository;
    rows: typeof workspace.todayBookings;
    items: Map<string, ServiceItem[]>;
  }>();
  const todayRows = workspace.todayBookings;
  useEffect(() => {
    if (!realtimeRepository || view !== 'dashboard' || !todayRows.length) return;
    let active = true;
    void realtimeRepository.previews(todayRows.slice(0, 3)).then(items => {
      if (active) setTodayPreview({ repo: realtimeRepository, rows: todayRows, items });
    }, reason => { if (active) reportError(reason); });
    return () => { active = false; };
  }, [realtimeRepository, view, todayRows, reportError]);
  const todayPreviews = todayPreview && todayPreview.repo === realtimeRepository && todayPreview.rows === todayRows
    ? todayPreview.items : undefined;
  const services = useMemo(() => workspace.services.map(row => withObservedVersion(row.data, row.version)), [workspace.services]);
  const customers = useMemo(() => workspace.customers.map(row => withObservedVersion(row.data, row.version)), [workspace.customers]);
  const categoryRows = useMemo(() => workspace.categories?.data.map(row => withObservedVersion(row,
    workspace.categories?.version)) ?? [], [workspace.categories]);
  return {
    data: {
      bills, bookings, services, customers, categories: categoryRows,
      addBill: async (bill: Omit<Bill, 'id'>): Promise<Bill | false> => {
        const id = await saveSale('bills', bill, false);
        return id ? { ...bill, id } : false;
      },
      updateBill: async (bill: Bill) => Boolean(await saveSale('bills', bill, false)),
      deleteBill: (id: string) => remove('bills', id),
      addBooking: async (booking: Omit<Booking, 'id'>) => Boolean(await saveSale('bookings', booking, false)),
      updateBooking: async (booking: Booking) => Boolean(await saveSale('bookings', booking, false)), deleteBooking: (id: string) => remove('bookings', id),
      addCustomer: saveCustomer, updateCustomer: saveCustomer, deleteCustomer: (id: string) => remove('customers', id),
      addService: saveService, updateService: saveService, deleteService: (id: string) => remove('services', id),
      addCategory: (name: string) => categories('add', name), updateCategory: (row: ServiceCategory) => categories('rename', row),
      deleteCategory: (id: string) => categories('remove', id), reorderCategories: (rows: ServiceCategory[]) => categories('order', rows),
      ...shop, updateShopName: (shopName: string) => saveSettings({ shopName }),
      updateBillTheme: (billTheme: string) => saveSettings({ billTheme }),
    },
    ready: realtimeRepository !== null, loading, viewLoading: workspace.loading, saving,
    error: writeFailure?.text ?? error, saved, reload, convert, detail, exportSnapshot,
    realtimeRepository, setView, setMonth, refresh, reportError, todayBookings, todayPreviews,
    offline: workspace.offline || connection === 'unavailable', checkingConnection: connection === 'checking',
    writeError: writeFailure?.code, outcomeUnknown: Boolean(unknown), retryUnknown, retryingConversion: Boolean(unknown?.[1].conversion),
    inspectConflict: conflictTarget ? inspectConflict : undefined, conflictPreview,
    closeConflictPreview: () => setConflictPreview(undefined),
    removeRecord: remove, removeCategory: (id: string, expected?: Revision) => categories('remove', id, expected),
    saveSettings, settingsVersion: workspace.settings?.version ?? null,
  };
}
