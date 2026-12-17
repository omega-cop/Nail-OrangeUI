import type { User } from 'firebase/auth';

type PushAccount = Pick<User, 'uid' | 'getIdToken'>;
type Binding = { uid: string; device: string };
export const bookingPushKinds = ['BOOKING_CREATED', 'BOOKING_REMINDER_24H', 'BOOKING_REMINDER_2H'] as const;
export type BookingPushKind = typeof bookingPushKinds[number];
const storageKey = 'nail-dev-push-device-v1';
export const pushDevEnabled = Boolean(__NAIL_PUSH_DEV_ORIGIN__);

function storedBinding(): Binding | null {
  const parsed = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Binding | null;
  return parsed && typeof parsed.uid === 'string' && /^[\da-f-]{36}$/.test(parsed.device) ? parsed : null;
}

async function deviceRequest(account: PushAccount, binding: Binding, method: string, subscription?: PushSubscription, suffix = '') {
  if (!pushDevEnabled || account.uid !== binding.uid) throw new Error('Invalid DEV push owner');
  const token = await account.getIdToken();
  const response = await fetch(`${__NAIL_PUSH_DEV_ORIGIN__}/v1/devices/${binding.device}${suffix}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(subscription ? { 'Content-Type': 'application/json' } : {}) },
    body: subscription ? JSON.stringify(subscription.toJSON()) : undefined,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(method === 'DELETE' ? 2000 : 10000),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response;
}

export async function revokeDevPush(account: PushAccount, notifyServer = true) {
  if (!pushDevEnabled) return;
  const binding = storedBinding();
  if (binding?.uid !== account.uid) return;
  localStorage.removeItem(storageKey);
  const unsubscribe = async () => {
    const registration = await navigator.serviceWorker?.getRegistration('/');
    await (await registration?.pushManager?.getSubscription())?.unsubscribe();
    for (const notification of await registration?.getNotifications() ?? []) {
      if (notification.data?.type === 'nail-dev-test' || notification.data?.uid === account.uid) notification.close();
    }
  };
  const results = await Promise.allSettled([
    unsubscribe(),
    notifyServer ? deviceRequest(account, binding, 'DELETE') : undefined,
  ]);
  if (results.every(result => result.status === 'rejected')) throw new Error('DEV push revoke failed');
}

export function supportsDevPush() {
  return pushDevEnabled && window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window
    && 'Notification' in window;
}

export async function prepareDevPush(account: PushAccount) {
  const registration = await navigator.serviceWorker.getRegistration('/');
  if (!registration?.active) throw new Error('Service Worker not ready');
  let binding = storedBinding();
  let subscription = await registration.pushManager.getSubscription();
  if (binding?.uid !== account.uid) {
    await subscription?.unsubscribe();
    subscription = null;
    binding = { uid: account.uid, device: crypto.randomUUID() };
    localStorage.setItem(storageKey, JSON.stringify(binding));
  }
  const response = await deviceRequest(account, binding, 'GET');
  const { endpointDigest, publicKey, preferences = [] } = await response.json() as {
    endpointDigest: string | null; publicKey: string; preferences?: BookingPushKind[];
  };
  const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
  // A key rotation requires a fresh subscription rather than sending with a mismatched key.
  const currentKey = subscription?.options.applicationServerKey;
  const currentBytes = currentKey ? new Uint8Array(currentKey) : null;
  if (subscription && (!currentBytes || currentBytes.length !== key.length
    || !key.every((byte, index) => byte === currentBytes[index]))) {
    await subscription.unsubscribe();
    subscription = null;
  }
  const digest = subscription ? Array.from(new Uint8Array(await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(subscription.endpoint),
  )), byte => byte.toString(16).padStart(2, '0')).join('') : null;
  return { registration, binding, key, preferences, enabled: digest !== null && digest === endpointDigest };
}

export async function enableDevPush(account: PushAccount, device: Awaited<ReturnType<typeof prepareDevPush>>) {
  // Called directly by the button; Safari must see the gesture before subscribing.
  const subscription = await device.registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: device.key,
  });
  const belongsHere = () => {
    const current = storedBinding();
    return current?.uid === account.uid && current.device === device.binding.device;
  };
  if (!belongsHere()) {
    await subscription.unsubscribe();
    throw new Error('DEV push owner changed');
  }
  try {
    await deviceRequest(account, device.binding, 'PUT', subscription);
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
  if (!belongsHere()) {
    await Promise.allSettled([subscription.unsubscribe(), deviceRequest(account, device.binding, 'DELETE')]);
    throw new Error('DEV push owner changed');
  }
}

export async function testDevPush(account: PushAccount, device: Awaited<ReturnType<typeof prepareDevPush>>) {
  await deviceRequest(account, device.binding, 'POST', undefined, '/test');
}

export async function setBookingPushPreference(account: PushAccount, binding: Binding, kind: BookingPushKind, enabled: boolean) {
  const response = await deviceRequest(account, binding, enabled ? 'PUT' : 'DELETE', undefined, `/preferences/${kind}`);
  const data = await response.json() as { preferences: BookingPushKind[] };
  return data.preferences;
}

export async function hintBookingPush(account: PushAccount, booking: string) {
  if (!pushDevEnabled || !/^[\w.-]{1,128}$/.test(booking)) return;
  const token = await account.getIdToken();
  await fetch(`${__NAIL_PUSH_DEV_ORIGIN__}/v1/bookings/sync`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ booking }), credentials: 'omit',
    redirect: 'error', signal: AbortSignal.timeout(5000),
  });
}

export function listenForBookingPush() {
  if (!pushDevEnabled || !navigator.serviceWorker) return;
  const receive = (event: MessageEvent) => {
    const data = event.data;
    if (event.source !== navigator.serviceWorker.controller || data?.type !== 'nail-booking'
      || typeof data.uid !== 'string' || data.uid.length > 128
      || typeof data.booking !== 'string' || !/^[\w.-]{1,128}$/.test(data.booking)) return;
    location.hash = new URLSearchParams({ booking: data.booking, owner: data.uid }).toString();
  };
  navigator.serviceWorker.addEventListener('message', receive);
  return () => navigator.serviceWorker.removeEventListener('message', receive);
}
