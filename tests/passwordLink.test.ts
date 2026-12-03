import assert from 'node:assert/strict';
import test from 'node:test';
import { FirebaseError } from 'firebase/app';
import { runPasswordLink, type PasswordLinkStage } from '../lib/passwordLink.ts';

type Options = Parameters<typeof runPasswordLink>[0];

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function options(uid: string, overrides: Partial<Options> = {}): Options {
  return {
    uid,
    signal: new AbortController().signal,
    reauthenticate: async () => {},
    link: async () => 'linked',
    onStage: () => {},
    ...overrides,
  };
}

test('waits for Google before linking, then reports the result', async () => {
  const google = deferred<void>();
  const stages: PasswordLinkStage[] = [];
  const attempt = runPasswordLink(options('success', {
    reauthenticate: () => google.promise,
    onStage: stage => stages.push(stage),
  }));

  assert.deepEqual(stages, []);
  google.resolve();
  assert.equal(await attempt, 'linked');
  assert.deepEqual(stages, ['linking']);
});

test('cancels the application attempt and ignores a late Google result', async t => {
  const controller = new AbortController();
  const google = deferred<void>();
  const link = t.mock.fn(async () => 'linked');
  const attempt = runPasswordLink(options('cancel', {
    signal: controller.signal,
    reauthenticate: () => google.promise,
    link,
  }));

  controller.abort();
  await assert.rejects(attempt, { code: 'auth/password-link-cancelled' });
  google.resolve();
  await google.promise;
  assert.equal(link.mock.callCount(), 0);
  assert.equal(await runPasswordLink(options('cancel', { link })), 'linked');
  assert.equal(link.mock.callCount(), 1);
});

test('bounds a missing popup response and handles a late rejection', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const google = deferred<void>();
  const link = t.mock.fn(async () => 'linked');
  const attempt = runPasswordLink(options('timeout', { reauthenticate: () => google.promise, link }));

  t.mock.timers.tick(120_000);
  await assert.rejects(attempt, { code: 'auth/password-link-google-timeout' });
  google.reject(new FirebaseError('auth/popup-closed-by-user', ''));
  assert.equal(await runPasswordLink(options('timeout', { link })), 'linked');
  assert.equal(link.mock.callCount(), 1);
});

for (const code of ['auth/popup-closed-by-user', 'auth/popup-blocked', 'auth/user-mismatch']) {
  test(`propagates ${code} and releases the account for retry`, async t => {
    const link = t.mock.fn(async () => 'linked');
    await assert.rejects(runPasswordLink(options(code, {
      reauthenticate: async () => { throw new FirebaseError(code, ''); },
      link,
    })), { code });
    assert.equal(link.mock.callCount(), 0);
    assert.equal(await runPasswordLink(options(code, { link })), 'linked');
  });
}

test('keeps a slow write locked even if the UI leaves, until Firebase settles', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const controller = new AbortController();
  const write = deferred<string>();
  const writing = deferred<void>();
  const stages: PasswordLinkStage[] = [];
  const link = t.mock.fn(() => write.promise);
  const input = options('slow-write', {
    signal: controller.signal,
    link,
    onStage: stage => {
      stages.push(stage);
      if (stage === 'linking') writing.resolve();
    },
  });
  const attempt = runPasswordLink(input);

  await writing.promise;
  controller.abort();
  t.mock.timers.tick(15_000);
  assert.deepEqual(stages, ['linking', 'waiting-for-firebase']);
  await assert.rejects(runPasswordLink(options(input.uid)), { code: 'auth/password-link-in-progress' });
  assert.equal(link.mock.callCount(), 1);
  write.resolve('linked');
  assert.equal(await attempt, 'linked');
  assert.equal(await runPasswordLink(options(input.uid)), 'linked');
});

test('does not start a second write when another tab holds the account lock', async t => {
  const navigator = globalThis.navigator;
  const descriptor = Object.getOwnPropertyDescriptor(navigator, 'locks');
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: async (name: string, lockOptions: LockOptions, callback: LockGrantedCallback<string>) => {
        assert.equal(name, 'nailSpa:auth:password-link:other-tab');
        assert.equal(lockOptions.ifAvailable, true);
        return callback(null);
      },
    },
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(navigator, 'locks', descriptor);
    else Reflect.deleteProperty(navigator, 'locks');
  });

  const link = t.mock.fn(async () => 'linked');
  await assert.rejects(runPasswordLink(options('other-tab', { link })), {
    code: 'auth/password-link-in-progress',
  });
  assert.equal(link.mock.callCount(), 0);
});

test('preserves a definite backend failure as a retryable error', async () => {
  const input = options('email-exists', {
    link: async () => { throw new FirebaseError('auth/email-already-in-use', ''); },
  });
  await assert.rejects(runPasswordLink(input), { code: 'auth/password-link-email-exists' });
  assert.equal(await runPasswordLink(options(input.uid)), 'linked');
});

test('blocks a duplicate write after an uncertain network failure', async t => {
  const backendFailure = new FirebaseError('auth/network-request-failed', '');
  const reauthenticate = t.mock.fn(async () => {});
  const link = t.mock.fn(async () => { throw backendFailure; });
  const input = options('unknown-write', { reauthenticate, link });

  await assert.rejects(runPasswordLink(input), { code: 'auth/password-link-unconfirmed' });
  await assert.rejects(runPasswordLink(input), { code: 'auth/password-link-unconfirmed' });
  assert.equal(link.mock.callCount(), 1);
  assert.equal(reauthenticate.mock.callCount(), 1);
});
