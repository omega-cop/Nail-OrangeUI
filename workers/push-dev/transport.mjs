import { encryptNotification, vapidHeaders } from '@block65/webcrypto-web-push';

const encoder = new TextEncoder();
const authorizationByOrigin = new Map();
let vapid;

async function authorization(env, subscription) {
  if (vapid?.subject !== env.VAPID_SUBJECT || vapid?.publicKey !== env.VAPID_PUBLIC_KEY ||
      vapid?.privateKey !== env.VAPID_PRIVATE_KEY) {
    vapid = { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
    authorizationByOrigin.clear();
  }
  const origin = new URL(subscription.endpoint).origin;
  const cached = authorizationByOrigin.get(origin);
  const now = Date.now();
  if (cached?.until > now) return cached.value;
  const credentials = vapid;
  const { headers } = await vapidHeaders(subscription, credentials);
  if (credentials === vapid) {
    if (authorizationByOrigin.size >= 8) authorizationByOrigin.delete(authorizationByOrigin.keys().next().value);
    authorizationByOrigin.set(origin, { value: headers.authorization, until: now + 10 * 60_000 });
  }
  return headers.authorization;
}

export async function sendPush(env, subscription, data, ttl, topic, send = (...args) => fetch(...args), expires) {
  if (ttl <= 0) throw new Error('Push expired');
  const target = {
    endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth },
  };
  if (expires !== undefined && expires <= Math.floor(Date.now() / 1000)) throw new Error('Push expired');
  const header = await authorization(env, target);
  const body = await encryptNotification(target, encoder.encode(JSON.stringify(data)));
  const remaining = expires === undefined ? ttl : expires - Math.floor(Date.now() / 1000);
  if (remaining <= 0) throw new Error('Push expired');
  return send(subscription.endpoint, {
    method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(7000),
    headers: {
      authorization: header, ttl: String(Math.min(ttl, remaining)), ...(topic ? { topic } : {}),
      'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream',
      'content-length': String(body.byteLength),
    },
  });
}
