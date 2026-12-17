import { firestoreBinding } from './firestore-oauth.mjs';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { appointmentPush, changePreference, kinds, listPreferences, revokeDevice } from './appointments.mjs';
import { validBookingId } from './booking-firestore.mjs';
import { sendPush } from './transport.mjs';

const project = 'nail--dev';
const issuer = `https://securetoken.google.com/${project}`;
const jwks = createRemoteJWKSet(new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
));
const devicePath = /^\/v1\/devices\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})(?:(\/test)|\/preferences\/([A-Z_\d]+))?$/;
const base64url = /^[A-Za-z0-9_-]+$/;
const providers = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com']);
const retentionSeconds = 90 * 86400;

export async function verifyDevToken(token, keys = jwks) {
  const { payload, protectedHeader } = await jwtVerify(token, keys, {
    issuer, audience: project, algorithms: ['RS256'],
    requiredClaims: ['sub', 'exp', 'iat', 'auth_time'],
  });
  const now = Math.floor(Date.now() / 1000);
  if (!protectedHeader.kid || payload.aud !== project || typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128
    || !Number.isInteger(payload.iat) || payload.iat > now
    || !Number.isInteger(payload.auth_time) || payload.auth_time > now) throw new Error('Invalid token');
  return payload;
}

function validKey(value, length) {
  return typeof value === 'string' && value.length === length && base64url.test(value);
}

async function readJson(request, limit) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json') || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  try { return JSON.parse(text + decoder.decode()); } catch { return null; }
}

async function readSubscription(request, now) {
  try {
    const { endpoint, keys, expirationTime } = await readJson(request, 4096) ?? {};
    if (typeof endpoint !== 'string' || endpoint.length > 2048) return null;
    const url = new URL(endpoint);
    if (url.href !== endpoint || url.protocol !== 'https:'
      || !(providers.has(url.hostname) || url.hostname.endsWith('.push.apple.com'))
      || url.port || url.username || url.password || url.hash || url.pathname === '/') return null;
    if (!validKey(keys?.p256dh, 87) || !validKey(keys?.auth, 22)) return null;
    const raw = Uint8Array.from(atob(keys.p256dh.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
    if (raw[0] !== 4) return null;
    await crypto.subtle.importKey('raw', raw, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    if (expirationTime != null && (!Number.isSafeInteger(expirationTime) || expirationTime <= now * 1000)) return null;
    return { endpoint, p256dh: keys.p256dh, auth: keys.auth,
      expires: expirationTime == null ? null : Math.ceil(expirationTime / 1000) };
  } catch {
    return null;
  }
}

export function createHandler({ verify = verifyDevToken, send = (...args) => fetch(...args) } = {}) {
  return async function handle(request, env, ctx) {
    const origin = request.headers.get('Origin');
    if (!origin || origin !== env.APP_ORIGIN
      || !['https://nail--dev.web.app', 'http://localhost:4173'].includes(origin)) return new Response(null, { status: 403 });
    const headers = {
      'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Cache-Control': 'no-store',
    };
    const json = (data, status = 200, extra = {}) => Response.json(data, { status, headers: { ...headers, ...extra } });
    const pathname = new URL(request.url).pathname;
    const route = devicePath.exec(pathname);
    const bookingSync = pathname === '/v1/bookings/sync';
    if (!route && !bookingSync) return json({ error: 'not_found' }, 404);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      ...headers, 'Access-Control-Allow-Methods': 'GET, PUT, DELETE, POST',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    } });

    const auth = request.headers.get('Authorization');
    if (!auth?.startsWith('Bearer ') || auth.length > 8192) return json({ error: 'unauthorized' }, 401);
    let claims;
    try { claims = await verify(auth.slice(7)); } catch { return json({ error: 'unauthorized' }, 401); }
    if (claims.email_verified !== true || claims.stagingTester !== true) return json({ error: 'forbidden' }, 403);

    const uid = claims.sub;
    if (!route) {
      if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      if (!firestoreBinding(env) || !ctx?.exports?.AppointmentTask) return json({ error: 'unavailable' }, 503);
      const { booking } = await readJson(request, 512).catch(() => null) ?? {};
      if (!validBookingId(booking)) return json({ error: 'invalid_booking_id' }, 400);
      const task = ctx.exports.AppointmentTask;
      ctx.waitUntil((async () => {
        const appointments = appointmentPush(env);
        if (!(await env.DB.prepare('SELECT 1 FROM booking_push_preferences WHERE uid = ? LIMIT 1').bind(uid).first())) return;
        await task.refresh(uid, booking);
        await dispatch(await appointments.due(uid, booking), job => task.deliver(job));
      })().catch(() => console.warn('DEV booking push sync failed')));
      return json({ accepted: true }, 202);
    }
    const device = route[1];
    const db = env.DB;
    const now = Math.floor(Date.now() / 1000);
    const row = () => db.prepare(`SELECT endpoint, p256dh, auth FROM push_device WHERE uid = ? AND device_id = ?
      AND updated_at > ? AND (expires_at IS NULL OR expires_at > ?)`).bind(uid, device, now - retentionSeconds, now).first();
    let stage = 'storage';
    try {
      if (route[3]) {
        if (!kinds.includes(route[3])) return json({ error: 'not_found' }, 404);
        if (!['PUT', 'DELETE'].includes(request.method)) return json({ error: 'method_not_allowed' }, 405);
        if (request.method === 'PUT' && !firestoreBinding(env)) return json({ error: 'unavailable' }, 503);
        if (request.method === 'PUT' && !await row()) return json({ error: 'not_registered' }, 404);
        await changePreference(db, uid, device, route[3], request.method === 'PUT', Date.now());
        return json({ preferences: await listPreferences(db, uid, device) });
      }
      if (!route[2] && request.method === 'DELETE') {
        await revokeDevice(db, uid, device);
        return json({ enabled: false });
      }
      if (!validKey(env.VAPID_PUBLIC_KEY, 87)) return json({ error: 'unavailable' }, 503);
      if (!route[2] && request.method === 'GET') {
        const subscription = await row();
        const endpointDigest = subscription ? Array.from(new Uint8Array(await crypto.subtle.digest(
          'SHA-256', new TextEncoder().encode(subscription.endpoint),
        )), byte => byte.toString(16).padStart(2, '0')).join('') : null;
        return json({ endpointDigest, publicKey: env.VAPID_PUBLIC_KEY, preferences: await listPreferences(db, uid, device) });
      }
      if (!route[2] && request.method === 'PUT') {
        const subscription = await readSubscription(request, now);
        if (!subscription) return json({ error: 'invalid_subscription' }, 400);
        const { endpoint, p256dh, auth: key, expires } = subscription;
        const result = await db.prepare(`
          INSERT INTO push_device (uid, device_id, endpoint, p256dh, auth, expires_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM push_device WHERE endpoint = ? AND (uid <> ? OR device_id <> ?))
            AND (EXISTS (SELECT 1 FROM push_device WHERE uid = ? AND device_id = ?)
              OR (SELECT count(*) FROM push_device WHERE uid = ?) < 10)
          ON CONFLICT(uid, device_id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh,
            auth = excluded.auth, expires_at = excluded.expires_at, updated_at = excluded.updated_at
        `).bind(uid, device, endpoint, p256dh, key, expires, now, endpoint, uid, device, uid, device, uid).run();
        return result.meta.changes ? json({ enabled: true }) : json({ error: 'device_conflict_or_limit' }, 409);
      }
      if (route[2] && request.method === 'POST') {
        if (!validKey(env.VAPID_PRIVATE_KEY, 43) || !env.VAPID_SUBJECT?.startsWith('mailto:')) {
          return json({ error: 'unavailable' }, 503);
        }
        const subscription = await row();
        if (!subscription) return json({ error: 'not_registered' }, 404);
        const reservation = await db.prepare(`INSERT INTO push_test_limit (uid, last_sent) VALUES (?, ?)
          ON CONFLICT(uid) DO UPDATE SET last_sent = excluded.last_sent WHERE last_sent <= ?`)
          .bind(uid, now, now - 60).run();
        if (!reservation.meta.changes) return json({ error: 'rate_limit' }, 429, { 'Retry-After': '60' });

        stage = 'provider';
        const result = await sendPush(env, subscription, { type: 'nail-dev-test' }, 60, undefined, send);
        if (result.status === 404 || result.status === 410) {
          await revokeDevice(db, uid, device, subscription.endpoint);
          return json({ error: 'expired' }, 410);
        }
        return result.ok ? json({ accepted: true }, 202) : json({ error: 'push_rejected' }, 502);
      }
      return json({ error: 'method_not_allowed' }, 405);
    } catch (error) {
      console.warn('DEV push failure', stage, error instanceof Error ? error.name : 'UnknownError');
      return json({ error: 'unavailable' }, 503);
    }
  };
}

async function dispatch(items, action) {
  for (let offset = 0; offset < items.length; offset += 4) {
    const outcomes = await Promise.allSettled(items.slice(offset, offset + 4).map(action));
    if (outcomes.some(result => result.status === 'rejected')) console.warn('DEV booking push task failed');
  }
}

export default {
  fetch: createHandler(),
  async scheduled(event, env, ctx) {
    const now = Math.floor(Date.now() / 1000);
    if (event.cron === '* * * * *') {
      if (!firestoreBinding(env) || !ctx?.exports?.AppointmentTask) {
        console.warn('DEV appointment cron unavailable');
        return;
      }
      const task = ctx.exports.AppointmentTask;
      const appointments = appointmentPush(env);
      // Give queued reminders a send attempt even when reconciliation is slow.
      // The second pass discovers new due jobs without immediately reattempting leased work.
      const batchSize = 16;
      const first = await appointments.due(null, null, batchSize, now);
      await dispatch(first, job => task.deliver(job));
      await dispatch(await appointments.owners(), ({ uid }) => task.reconcile(uid));
      const jobs = await appointments.due(null, null, batchSize, now);
      if (jobs.length === batchSize) console.warn('DEV booking push dispatch batch full');
      await dispatch(jobs, job => task.deliver(job));
      return;
    }
    await env.DB.batch([
      env.DB.prepare('DELETE FROM push_device WHERE expires_at <= ?').bind(now),
      env.DB.prepare('DELETE FROM push_device WHERE updated_at <= ?').bind(now - retentionSeconds),
      env.DB.prepare('DELETE FROM push_test_limit WHERE last_sent <= ?').bind(now - 86400),
      env.DB.prepare(`DELETE FROM booking_push_preferences WHERE NOT EXISTS
        (SELECT 1 FROM push_device d WHERE d.uid=booking_push_preferences.uid AND d.device_id=booking_push_preferences.device_id)`),
      env.DB.prepare('DELETE FROM booking_push_job WHERE expires <= ?').bind(now - retentionSeconds),
      env.DB.prepare(`DELETE FROM booking_push_scan WHERE NOT EXISTS
        (SELECT 1 FROM booking_push_preferences p WHERE p.uid=booking_push_scan.uid)`),
    ]);
  },
};
