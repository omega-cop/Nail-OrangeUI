import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

test('push and click handlers share the existing worker and ignore unrelated notifications', async () => {
  const handlers = new Map();
  const calls = [];
  const scope = 'https://nail--dev.web.app/';
  let windows = [];
  const self = {
    addEventListener: (type, callback) => handlers.set(type, callback),
    registration: { scope, showNotification: (title, options) => calls.push([title, options]) },
    clients: { matchAll: async () => windows, openWindow: url => calls.push(url) },
  };
  const read = name => readFileSync(new URL(`../../lib/${name}.js`, import.meta.url), 'utf8');
  runInNewContext(read('pwa-update-worker') + read('pwa-push-dev'), { self, URL, URLSearchParams });
  assert.ok(handlers.has('install') && handlers.has('activate') && handlers.has('message'));

  const dispatch = async (type, fields) => {
    let done;
    handlers.get(type)({ ...fields, waitUntil: value => { done = value; } });
    await done;
  };
  await dispatch('push', { data: { json: () => ({ type: 'unrelated' }) } });
  assert.equal(calls.length, 0);
  await dispatch('push', { data: { json: () => ({ type: 'nail-dev-test', body: 'untrusted' }) } });
  const [title, options] = calls[0];
  assert.equal(title, 'Nail Spa DEV');
  assert.notEqual(options.body, 'untrusted');
  const notification = { data: options.data, close: () => calls.push('closed') };
  await dispatch('notificationclick', { notification });
  assert.equal(calls.at(-1), scope);
  windows = [{ url: scope, frameType: 'top-level', focus: () => calls.push('focused') }];
  await dispatch('notificationclick', { notification });
  assert.equal(calls.at(-1), 'focused');
  await dispatch('push', { data: { json: () => ({
    type: 'BOOKING_CREATED', title: 'Booking', body: 'Fixture', booking: 'booking-1', uid: 'tester-1', tag: 'a'.repeat(32),
  }) } });
  const [, booking] = calls.at(-1);
  windows = [];
  await dispatch('notificationclick', { notification: { data: booking.data, close: () => {} } });
  const url = new URL(calls.at(-1));
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('booking'), 'booking-1');
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('owner'), 'tester-1');
});
