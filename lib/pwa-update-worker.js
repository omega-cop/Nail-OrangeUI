// Loaded by Workbox with a build-specific URL. Each window must consent before activation.
let coordinating;

async function report(kind) {
  if (!self.nailPwaLab) return;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 1500);
  try {
    await fetch(`/__nail_pwa_lab.json?event=${kind}&build=${self.nailPwaBuildId}`, {
      method: 'POST', cache: 'no-store', credentials: 'omit', signal: abort.signal,
    });
  } catch {
    // The diagnostic endpoint must never prevent install or activation.
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('install', event => {
  const installing = self.registration.installing;
  installing?.addEventListener('statechange', () => {
    if (installing.state === 'installed') void report('installed');
    if (installing.state === 'redundant') void report('install-redundant');
  });
  event.waitUntil(report('install-start'));
});

self.addEventListener('activate', event => { event.waitUntil(report('activate-start')); });

async function appWindows() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return windows.filter(client => client.url.startsWith(self.registration.scope) && client.frameType !== 'nested');
}

function ask(client, type, ticket) {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = value => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 2200);
    channel.port1.onmessage = ({ data }) => finish(data === true);
    try {
      client.postMessage({ type, ticket }, [channel.port2]);
    } catch {
      finish(null);
    }
  });
}

async function coordinate() {
  const ticket = crypto.randomUUID();
  const windows = await appWindows();
  const votes = await Promise.all(windows.map(client => ask(client, 'NAIL_PWA_CHECK', ticket)));
  if (!votes.every(Boolean)) {
    await report(votes.includes(null) ? 'blocked-unresponsive' : 'blocked-busy');
    return;
  }
  let accepted = false;
  try {
    const replies = await Promise.all(windows.map(client => ask(client, 'NAIL_PWA_PREPARE', ticket)));
    if (!replies.every(Boolean)) return;
    const finalWindows = await appWindows();
    if (finalWindows.some(client => !windows.some(checked => checked.id === client.id))) return;
    await self.skipWaiting();
    accepted = true;
  } finally {
    if (!accepted) {
      for (const client of windows) client.postMessage({ type: 'NAIL_PWA_RELEASE', ticket });
    }
  }
}

self.addEventListener('message', event => {
  if (event.data?.type === 'NAIL_PWA_VERSION') {
    event.ports[0]?.postMessage(self.nailPwaBuildId);
  }
  if (event.data?.type === 'NAIL_PWA_ACTIVATE' && self.registration.waiting) {
    coordinating ??= coordinate().finally(() => { coordinating = undefined; });
    event.waitUntil(coordinating);
  }
});
