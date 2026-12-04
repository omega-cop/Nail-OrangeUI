import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FirestoreV2Repository, SaleHeader, SaleGroup, SalesPage, SalesScope } from '../lib/data/firestoreRepositoryV2';
import { salesScopeKey } from '../lib/data/salesRanges';

type Result = { repo: FirestoreV2Repository; key: string; rows: SaleHeader[]; more: boolean };
type ConfirmedWindow = { repo: FirestoreV2Repository; key: string; page: SalesPage };
const noRows: SaleHeader[] = [];

export function usePagedSales(repo: FirestoreV2Repository | null, group: SaleGroup, day: string,
  term: string, pageSize: number, refresh: number, onError?: (reason: unknown) => void) {
  const scope = useMemo<SalesScope>(() => ({ group, ...(group === 'bills' && day ? { dates: { from: day, through: day } } : {}) }),
    [group, day]);
  const search = term.toLowerCase();
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    if (!repo) return;
    const timer = setTimeout(() => setDebounced(search), search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [repo, search]);
  const termReady = search === debounced;
  const key = JSON.stringify([salesScopeKey(scope), search]);
  const [expanded, setExpanded] = useState<{ key: string; size: number }>();
  const count = expanded?.key === key ? expanded.size : pageSize;
  const [current, setCurrent] = useState<Result>();
  const window = useRef<ConfirmedWindow>();
  const [request, setRequest] = useState<{ key: string; size: number }>();
  const [offlineKey, setOfflineKey] = useState<string>();
  const [failedKey, setFailedKey] = useState<string>();
  const snapshot = current?.repo === repo && current.key === key ? current : null;

  useEffect(() => {
    if (!repo || !termReady) return;
    let active = true;
    setFailedKey(undefined);
    setRequest({ key, size: count });
    const report = (reason: unknown) => {
      if (!active) return;
      setRequest(undefined);
      setFailedKey(key);
      onError?.(reason);
    };
    function accept(rows: SaleHeader[], more: boolean) {
      if (!active || !repo) return;
      setCurrent(last => last?.repo === repo && last.key === key && last.rows === rows && last.more === more
        ? last : { repo, key, rows, more });
      setRequest(undefined);
    }

    if (!search && count === pageSize) {
      // A new page chain is always anchored on a fresh, revision-checked server window.
      window.current = undefined;
      const stop = repo.observeSales(scope, pageSize, {
        value: (page, source) => {
          if (!active) return;
          setOfflineKey(source === 'cache' ? key : undefined);
          if (source === 'server') accept(page.rows, page.more);
        },
        error: report,
      });
      return () => { active = false; stop(); };
    }

    let latest = -1;
    let sequence = 0;
    let online = false;
    let busy = false;
    let failed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = repo.observeRevision({
      value: (revision, source) => {
        if (source === 'cache') {
          online = false;
          busy = false;
          sequence++;
          clearTimeout(timer);
          if (active) { setOfflineKey(key); setRequest(undefined); }
          return;
        }
        const reconnect = !online;
        online = true;
        if (!active || revision < latest || (revision === latest && !reconnect && (busy || !failed))) return;
        setOfflineKey(undefined);
        setFailedKey(undefined);
        latest = revision;
        const serial = ++sequence;
        busy = true;
        failed = false;
        clearTimeout(timer);
        setRequest({ key, size: count });
        timer = setTimeout(() => {
          if (!active || serial !== sequence) return;
          const previous = window.current;
          const matching = previous?.repo === repo && previous.key === key && previous.page.revision === revision
            ? previous.page : undefined;
          const result = search ? repo.salesHistory(scope, revision)
            : matching && (!matching.next || matching.rows.length >= count) ? Promise.resolve(matching)
            : matching?.next ? repo.readSales(scope, count - matching.rows.length, matching.next)
              .then(page => ({ ...page, rows: [...matching.rows, ...page.rows] }))
            : repo.readSales(scope, count);
          void result.then(page => {
            if (!active || serial !== sequence || page.revision < latest) return;
            if (!search) window.current = { repo, key, page };
            const rows = search ? page.rows.filter(row => row.data.customerName.toLowerCase().includes(search)) : page.rows;
            accept(search ? rows.slice(0, count) : rows, search ? rows.length > count : page.next !== null);
          }).catch(reason => {
            if (!active || serial !== sequence) return;
            // If a transaction landed between marker observations, re-anchor the cursor once.
            if ((reason as { code?: string })?.code === 'conflict' && !search) {
              void repo.readSales(scope, count).then(page => {
                if (!active || serial !== sequence) return;
                window.current = { repo, key, page };
                accept(page.rows, page.next !== null);
              }).catch(error => { if (active && serial === sequence) { failed = true; report(error); } });
              return;
            }
            failed = true;
            report(reason);
          }).finally(() => { if (serial === sequence) busy = false; });
        }, revision === 0 || reconnect ? 0 : 120);
      },
      error: report,
    });
    return () => { active = false; clearTimeout(timer); stop(); };
  }, [repo, scope, search, termReady, key, count, pageSize, refresh, onError]);

  const loading = Boolean(repo && (!termReady || (request?.key === key && request.size === count)));
  const more = Boolean(snapshot?.more && offlineKey !== key && failedKey !== key);
  const next = useCallback(() => {
    if (loading || !more) return;
    setRequest({ key, size: count + pageSize });
    setExpanded({ key, size: count + pageSize });
  }, [key, count, pageSize, loading, more]);
  return {
    rows: snapshot?.rows ?? noRows,
    more,
    loading,
    next,
  };
}
