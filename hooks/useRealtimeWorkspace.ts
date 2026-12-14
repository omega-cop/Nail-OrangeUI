import { useCallback, useEffect, useMemo, useState } from 'react';
import type { View } from '../types';
import type { FirestoreV2Repository, SaleHeader, SalesScope, Workspace } from '../lib/data/firestoreRepositoryV2';
import type { ReadObserver } from '../lib/data/sharedReads';
import { dashboardRange, monthRange, todayInShop } from '../lib/data/salesRanges';
import { businessDateBounds } from '../lib/data/businessDates';

const noSales: SaleHeader[] = [];
const noCustomers: Workspace['customers'] = [];
const noServices: Workspace['services'] = [];
type Subscribe<T> = (repo: FirestoreV2Repository, observer: ReadObserver<T>) => () => void;
type Subscribed<T> = { owner: FirestoreV2Repository; key: string; value: T; source: 'server' | 'cache' };
const settings: Subscribe<Workspace['settings']> = (repo, observer) => repo.observeSettings(observer);
const customers: Subscribe<Workspace['customers']> = (repo, observer) => repo.observeCustomers(observer);
const services: Subscribe<Workspace['services']> = (repo, observer) => repo.observeServices(observer);
const categories: Subscribe<Workspace['categories']> = (repo, observer) => repo.observeCategories(observer);

function useObserved<T>(repo: FirestoreV2Repository | null, key: string | null, refresh: number,
  subscribe: Subscribe<T>, onError: (reason: unknown) => void) {
  const [current, setCurrent] = useState<Subscribed<T>>();
  useEffect(() => {
    if (!repo || key === null) return;
    let active = true;
    const stop = subscribe(repo, {
      value: (value, source) => {
        if (active) {
          setCurrent(last => last?.owner === repo && last.key === key && last.value === value && last.source === source
            ? last : { owner: repo, key, value, source });
        }
      },
      error: reason => { if (active) onError(reason); },
    });
    return () => { active = false; stop(); };
  }, [repo, key, refresh, subscribe, onError]);
  return current?.owner === repo && current.key === key ? current : undefined;
}

function useHistory(repo: FirestoreV2Repository | null, scope: SalesScope, enabled: boolean, refresh: number,
  onError: (reason: unknown) => void) {
  const subscribe = useCallback<Subscribe<SaleHeader[]>>((active, observer) => {
    let latest = -1;
    let sequence = 0;
    let connected = false;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = active.observeRevision({
      value: (revision, source) => {
        if (source === 'cache') {
          connected = false;
          sequence++;
          clearTimeout(timer);
          return;
        }
        if (revision < latest || (connected && revision === latest)) return;
        connected = true;
        const first = latest < 0;
        latest = revision;
        const serial = ++sequence;
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (!alive || serial !== sequence) return;
          void active.salesHistory(scope, revision).then(page => {
            if (alive && serial === sequence) observer.value(page.rows, 'server');
          }, reason => { if (alive && serial === sequence) observer.error(reason); });
        }, first ? 0 : 180);
      },
      error: onError,
    });
    return () => { alive = false; clearTimeout(timer); stop(); };
  }, [scope, onError]);
  return useObserved(repo, enabled ? scope.group : null, refresh, subscribe, onError);
}

const allBills: SalesScope = { group: 'bills' };
const allBookings: SalesScope = { group: 'bookings' };

export function useRealtimeWorkspace(repo: FirestoreV2Repository | null, view: View, month: string, refresh: number,
  onError: (reason: unknown) => void) {
  const [today, setToday] = useState(todayInShop);
  useEffect(() => {
    if (!repo) return;
    const updateDay = () => setToday(todayInShop());
    const { end } = businessDateBounds({ from: today, through: today });
    const timer = setTimeout(updateDay, Math.max(0, +end - Date.now()));
    document.addEventListener('visibilitychange', updateDay);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', updateDay);
    };
  }, [repo, today]);

  const catalogNeeded = view === 'services' || view === 'editor';
  const customersNeeded = view === 'customers' || view === 'editor';
  const ranges = useMemo(() => view === 'revenue-calendar' ? monthRange(month || today.slice(0, 7)) : dashboardRange(today),
    [month, today, view]);
  const reportNeeded = view === 'dashboard' || view === 'revenue-calendar';
  const report = useCallback<Subscribe<SaleHeader[]>>((active, observer) => active.observeSales(
    { group: 'bills', dates: ranges }, undefined, { ...observer, value: (page, source) => observer.value(page.rows, source) }),
  [ranges.from, ranges.through]);
  const bookingsToday = useCallback<Subscribe<SaleHeader[]>>((active, observer) => active.observeSales(
    { group: 'bookings', dates: { from: today, through: today } }, undefined,
    { ...observer, value: (page, source) => observer.value(page.rows, source) }), [today]);
  const sales = useObserved(repo, reportNeeded ? ranges.from + ranges.through : null, refresh, report, onError);
  const todayRows = useObserved(repo, view === 'dashboard' ? today : null, refresh, bookingsToday, onError);
  const billHistory = useHistory(repo, allBills, customersNeeded, refresh, onError);
  const bookingHistory = useHistory(repo, allBookings, view === 'editor', refresh, onError);
  const shop = useObserved(repo, 'shop', refresh, settings, onError);
  const people = useObserved(repo, customersNeeded ? 'customers' : null, refresh, customers, onError);
  const serviceRows = useObserved(repo, catalogNeeded ? 'services' : null, refresh, services, onError);
  const categoryRows = useObserved(repo, catalogNeeded ? 'catalog' : null, refresh, categories, onError);
  return {
    bills: sales?.value ?? billHistory?.value ?? noSales,
    bookings: bookingHistory?.value ?? todayRows?.value ?? noSales,
    todayBookings: todayRows?.value ?? noSales,
    serverReady: shop?.source === 'server' && (view !== 'dashboard' || todayRows?.source === 'server'),
    offline: [todayRows, shop, sales, people, serviceRows, categoryRows].some(result => result?.source === 'cache'),
    services: serviceRows?.value ?? noServices,
    categories: categoryRows?.value ?? null,
    customers: people?.value ?? noCustomers,
    settings: shop?.value ?? null,
    loading: Boolean(repo && (!shop || (reportNeeded && !sales) || (catalogNeeded && (!serviceRows || !categoryRows))
      || (customersNeeded && (!people || !billHistory)) || (view === 'editor' && !bookingHistory))),
  };
}
