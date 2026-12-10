import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

export const appBuildId = __PWA_BUILD_ID__;

const blockers = new Set<() => boolean>();
const listeners = new Set<() => void>();
const reloadKey = 'nailSpa:pwa:reload-version';
let status: 'idle' | 'updating' | 'updated' = 'idle';
let ready = false;

export function useUpdateBlocker(isBlocked: () => boolean) {
  const check = useRef(isBlocked);
  useLayoutEffect(() => { check.current = isBlocked; });
  useLayoutEffect(() => {
    const predicate = () => check.current();
    blockers.add(predicate);
    return () => { blockers.delete(predicate); };
  }, []);
}

export function usePwaUpdateStatus() {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => status);
}

export function markPwaReady() { ready = true; }

function setStatus(value: typeof status) {
  if (status === value) return;
  status = value;
  for (const listener of listeners) listener();
}

function workerVersion(worker: ServiceWorker) {
  return new Promise<string | undefined>(resolve => {
    const channel = new MessageChannel();
    const finish = (id?: string) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(id);
    };
    const timer = setTimeout(finish, 1500);
    channel.port1.onmessage = ({ data }) => finish(typeof data === 'string' ? data : undefined);
    try {
      worker.postMessage({ type: 'NAIL_PWA_VERSION' }, [channel.port2]);
    } catch {
      finish();
    }
  });
}

export function startPwaUpdates(root: HTMLElement) {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  const workers = navigator.serviceWorker;
  const safe = () => ready && !Array.from(blockers).some(blocked => blocked());
  let registration: ServiceWorkerRegistration | undefined;
  let checking = false;
  let held: string | undefined;
  let releaseTimer: ReturnType<typeof setTimeout>;
  let seenController: ServiceWorker | null = null;
  let activeVersion: string | undefined;
  function pauseWorkspace(paused: boolean) {
    const workspace = root.querySelector<HTMLElement>('[data-pwa-workspace]');
    if (workspace) workspace.inert = paused;
  }
  try {
    if (sessionStorage.getItem(reloadKey) === appBuildId) {
      sessionStorage.setItem(reloadKey, 'shown:' + appBuildId);
      setStatus('updated');
      setTimeout(() => { if (status === 'updated') setStatus('idle'); }, 5000);
    }
  } catch {
    // An unavailable session store disables automatic reload rather than risking a loop.
  }

  function release(ticket?: string) {
    if (held !== ticket) return;
    held = undefined;
    clearTimeout(releaseTimer);
    pauseWorkspace(false);
    if (status === 'updating') setStatus('idle');
  }

  function reloadIfSafe() {
    if (!activeVersion || activeVersion <= appBuildId || !safe() || !navigator.onLine) return;
    try {
      const attempted = sessionStorage.getItem(reloadKey);
      if (attempted === activeVersion || attempted === 'shown:' + activeVersion) return;
      sessionStorage.setItem(reloadKey, activeVersion);
    } catch {
      release(held);
      return;
    }
    pauseWorkspace(true);
    setStatus('updating');
    location.reload();
  }

  async function reconcileController() {
    const controller = workers.controller;
    if (controller && controller !== seenController) {
      seenController = controller;
      activeVersion = undefined;
      const version = await workerVersion(controller);
      if (workers.controller === controller) {
        activeVersion = version;
        if (version && __IPHONE_EMULATOR_ORIGIN__) {
          void fetch(`/__nail_pwa_lab.json?event=controller-seen&build=${encodeURIComponent(version)}`, {
            method: 'POST', credentials: 'omit', cache: 'no-store',
          }).catch(() => {});
        }
      }
    }
    reloadIfSafe();
  }

  function requestActivation() {
    if (!navigator.onLine || document.visibilityState !== 'visible') return;
    void reconcileController();
    if (safe() && !held) registration?.waiting?.postMessage({ type: 'NAIL_PWA_ACTIVATE' });
  }

  async function check() {
    if (checking || !navigator.onLine || document.visibilityState !== 'visible') return;
    checking = true;
    try {
      registration ??= await workers.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      await registration.update();
    } catch {
      // Keep the current shell when the network or the next build is unavailable.
    } finally {
      checking = false;
      requestActivation();
    }
  }

  workers.addEventListener('message', event => {
    const { type, ticket } = event.data ?? {};
    if (type === 'NAIL_PWA_RELEASE' && typeof ticket === 'string') release(ticket);
    if (type !== 'NAIL_PWA_CHECK' && type !== 'NAIL_PWA_PREPARE') return;
    const allow = safe() && !held;
    if (allow && type === 'NAIL_PWA_PREPARE' && typeof ticket === 'string') {
      held = ticket;
      pauseWorkspace(true);
      setStatus('updating');
      releaseTimer = setTimeout(() => release(ticket), 8000);
    }
    event.ports[0]?.postMessage(allow);
  });
  workers.addEventListener('controllerchange', () => { void reconcileController(); });
  document.addEventListener('visibilitychange', () => { void check(); });
  window.addEventListener('online', () => { void check(); });
  window.addEventListener('pageshow', () => { void check(); });
  setInterval(check, 5 * 60 * 1000);
  // A waiting worker can retry locally as tabs finish editing, without fetching the network.
  setInterval(requestActivation, 4000);
  void check();
}
