import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { MessageChannel } from 'node:worker_threads';

const source = readFileSync(new URL('../lib/pwa-update-worker.js', import.meta.url), 'utf8');

function tab(id: string, allowed: (type: string) => boolean = () => true) {
  const messages: string[] = [];
  return {
    id, url: 'https://example.test/', frameType: 'top-level', messages,
    postMessage({ type }: { type: string }, [port] = [] as MessageChannel['port2'][]) {
      messages.push(type);
      port?.postMessage(allowed(type));
    },
  };
}

function waitingWorker(windows: () => ReturnType<typeof tab>[]) {
  let activations = 0;
  let onMessage!: (event: { data: { type: string }; waitUntil: (work: Promise<void>) => void }) => void;
  runInNewContext(source, {
    self: {
      registration: { scope: 'https://example.test/', waiting: true },
      clients: { matchAll: async () => windows() },
      skipWaiting: async () => { activations++; },
      addEventListener: (_: string, callback: typeof onMessage) => { onMessage = callback; },
    },
    MessageChannel, crypto, setTimeout, clearTimeout,
  });
  const wake = () => new Promise<void>((resolve, reject) => {
    onMessage({ data: { type: 'NAIL_PWA_ACTIVATE' }, waitUntil: work => void work.then(resolve, reject) });
  });
  return { wake, activations: () => activations };
}

test('a blocked window leaves the worker waiting, then two requests share one safe activation', async () => {
  let dirty = true;
  const one = tab('one'), two = tab('two', () => !dirty);
  const worker = waitingWorker(() => [one, two]);
  await worker.wake();
  assert.equal(worker.activations(), 0);
  assert.deepEqual(one.messages, ['NAIL_PWA_CHECK']);
  dirty = false;
  await Promise.all([worker.wake(), worker.wake()]);
  assert.equal(worker.activations(), 1);
  assert.equal(one.messages.filter(type => type === 'NAIL_PWA_PREPARE').length, 1);
});

test('a tab that becomes busy before the activation vote releases the prepared tabs', async () => {
  const one = tab('one'), two = tab('two', type => type !== 'NAIL_PWA_PREPARE');
  const worker = waitingWorker(() => [one, two]);
  await worker.wake();
  assert.equal(worker.activations(), 0);
  assert.deepEqual(one.messages, ['NAIL_PWA_CHECK', 'NAIL_PWA_PREPARE', 'NAIL_PWA_RELEASE']);
});

test('a window joining after preparation must participate in the next activation attempt', async () => {
  const one = tab('one'), late = tab('late');
  let enumeration = 0;
  const worker = waitingWorker(() => ++enumeration === 1 ? [one] : [one, late]);
  await worker.wake();
  assert.equal(worker.activations(), 0);
  assert.equal(one.messages.at(-1), 'NAIL_PWA_RELEASE');
});
