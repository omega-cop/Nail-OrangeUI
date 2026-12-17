import { firestoreBinding } from './firestore-oauth.mjs';
import { bookingReader, validBookingId } from './booking-firestore.mjs';
import { sendPush } from './transport.mjs';

export const kinds = ['BOOKING_CREATED', 'BOOKING_REMINDER_24H', 'BOOKING_REMINDER_2H'];
const offsets = { BOOKING_CREATED: 0, BOOKING_REMINDER_24H: 86400, BOOKING_REMINDER_2H: 7200 };
const titles = { BOOKING_CREATED: 'Lịch hẹn mới', BOOKING_REMINDER_24H: 'Nhắc lịch hẹn trước 24 giờ',
  BOOKING_REMINDER_2H: 'Nhắc lịch hẹn trước 2 giờ' };
const tolerance = 120;
const scanPageSize = 10;
const scanPageCount = 4;
const leaseSeconds = 20;
const age = 90 * 86400;
const nowSeconds = () => Math.floor(Date.now() / 1000);
const active = 'd.updated_at > ? AND (d.expires_at IS NULL OR d.expires_at > ?)';
const identity = job => [job.uid, job.booking, job.device_id, job.kind];
const jobKey = 'uid = ? AND booking = ? AND device_id = ? AND kind = ?';
const appointmentTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23',
});

function timing(booking, kind) {
  const due = kind === 'BOOKING_CREATED' ? booking.created : booking.starts - offsets[kind];
  const eligible = kind === 'BOOKING_CREATED' || due > booking.created;
  return { due, expires: Math.min(due + tolerance, booking.starts), eligible };
}

function enqueue(db, uid, booking, kind, now) {
  const { due, expires, eligible } = timing(booking, kind);
  if (!eligible || expires <= now) return null;
  const optIn = kind === 'BOOKING_CREATED' ? 'p.enabled_at < ?' : 'p.enabled_at <= ?';
  const consentCutoff = kind === 'BOOKING_CREATED' ? booking.createdMs : due * 1000;
  return db.prepare(`
    INSERT INTO booking_push_job(uid, booking, device_id, kind, due, expires, next_attempt)
    SELECT d.uid, ?, d.device_id, p.kind, ?, ?, ?
    FROM booking_push_preferences p JOIN push_device d USING(uid, device_id)
    WHERE d.uid = ? AND p.kind = ? AND ${optIn} AND ${active}
    ON CONFLICT(uid, booking, device_id, kind) DO UPDATE SET due = excluded.due, expires = excluded.expires,
      next_attempt = excluded.next_attempt, attempts = 0, state = 'pending', lease = NULL
    WHERE booking_push_job.state = 'cancelled'
      OR (booking_push_job.state = 'pending' AND booking_push_job.due <> excluded.due)
  `).bind(booking.id, due, expires, due, uid, kind, consentCutoff, now - age, now);
}

export async function listPreferences(db, uid, device) {
  const { results } = await db.prepare('SELECT kind FROM booking_push_preferences WHERE uid = ? AND device_id = ?')
    .bind(uid, device).all();
  return results.map(row => row.kind);
}

export async function changePreference(db, uid, device, kind, enabled, nowMs) {
  if (!kinds.includes(kind)) throw new Error('Invalid notification kind');
  const now = Math.floor(nowMs / 1000);
  if (enabled) {
    await db.prepare(`INSERT OR IGNORE INTO booking_push_preferences (uid, device_id, kind, enabled_at)
      SELECT uid, device_id, ?, ? FROM push_device d WHERE uid = ? AND device_id = ? AND ${active}`)
      .bind(kind, nowMs, uid, device, now - age, now).run();
  } else {
    await db.batch([
      db.prepare('DELETE FROM booking_push_preferences WHERE uid = ? AND device_id = ? AND kind = ?').bind(uid, device, kind),
      db.prepare(`UPDATE booking_push_job SET state='cancelled', lease=NULL
        WHERE uid = ? AND device_id = ? AND kind = ? AND state='pending'`).bind(uid, device, kind),
    ]);
  }
}

export async function revokeDevice(db, uid, device, endpoint = null) {
  const match = 'uid = ? AND device_id = ?';
  const current = endpoint ? ` AND EXISTS (SELECT 1 FROM push_device WHERE ${match} AND endpoint = ?)` : '';
  const args = endpoint ? [uid, device, uid, device, endpoint] : [uid, device];
  await db.batch([
    db.prepare(`DELETE FROM booking_push_preferences WHERE ${match}${current}`).bind(...args),
    db.prepare(`DELETE FROM booking_push_job WHERE ${match} AND state != 'sent'${current}`).bind(...args),
    db.prepare(`DELETE FROM push_device WHERE ${match}${endpoint ? ' AND endpoint = ?' : ''}`)
      .bind(...(endpoint ? [uid, device, endpoint] : [uid, device])),
  ]);
}

export function appointmentPush(env, {
  clock = nowSeconds, reader = uid => bookingReader(firestoreBinding(env), uid), send = sendPush, tasks,
} = {}) {
  const db = env.DB;
  return {
    async refresh(uid, id, verifiedBooking) {
      if (!validBookingId(id)) return;
      const now = clock();
      const booking = verifiedBooking === undefined ? await reader(uid).get(id) : verifiedBooking;
      const ignored = kinds.filter(kind => !booking || !timing(booking, kind).eligible || timing(booking, kind).expires <= now);
      const statements = ignored.map(kind => db.prepare(`UPDATE booking_push_job SET state='cancelled', lease=NULL
        WHERE uid = ? AND booking = ? AND kind = ? AND state='pending'`).bind(uid, id, kind));
      if (booking) {
        for (const kind of kinds) {
          const insert = enqueue(db, uid, booking, kind, now);
          if (insert) statements.push(insert);
        }
      }
      if (statements.length) await db.batch(statements);
    },
    async due(uid = null, booking = null, limit = 20, readyAt = clock()) {
      const now = clock();
      const filter = uid ? ' AND uid = ? AND booking = ?' : '';
      return (await db.prepare(`SELECT uid, booking, device_id, kind FROM booking_push_job
        WHERE state='pending' AND attempts < 3 AND next_attempt <= ? AND expires > ?${filter} ORDER BY expires, next_attempt LIMIT ?`)
        .bind(readyAt, now, ...(uid ? [uid, booking] : []), limit).all()).results;
    },
    async owners() {
      const now = clock();
      return (await db.prepare(`SELECT p.uid FROM booking_push_preferences p JOIN push_device d USING(uid, device_id)
        LEFT JOIN booking_push_scan s ON s.uid = p.uid WHERE ${active}
        GROUP BY p.uid ORDER BY COALESCE(MAX(s.checked_at), 0), p.uid LIMIT 8`).bind(now - age, now).all()).results;
    },
    async reconcilePage(uid, field, from, until, selected, now, cursor) {
      const result = await reader(uid).window(field, from, until, cursor, scanPageSize);
      const statements = result.rows.flatMap(booking => selected.map(kind => enqueue(db, uid, booking, kind, now))).filter(Boolean);
      if (statements.length) await db.batch(statements);
      return result.cursor;
    },
    async reconcile(uid) {
      const now = clock();
      const preferences = (await db.prepare(`SELECT DISTINCT p.kind FROM booking_push_preferences p
        JOIN push_device d USING(uid,device_id) WHERE p.uid = ? AND ${active}`)
        .bind(uid, now - age, now).all()).results.map(row => row.kind);
      const previous = await db.prepare('SELECT checked_at FROM booking_push_scan WHERE uid = ?').bind(uid).first();
      const pages = tasks ?? this;
      async function scan(field, from, until, selected) {
        let cursor = null;
        for (let page = 0; page < scanPageCount; page++) {
          cursor = await pages.reconcilePage(uid, field, from, until, selected, now, cursor);
          if (!cursor) break;
        }
        if (cursor) console.warn('DEV booking push reconciliation page limit');
      }
      // Reconcile modified bookings even if the browser closed before sending its hint.
      // The date windows also find reminders for bookings that predate the device opt-in.
      if (preferences.length) await scan('updatedAt', Math.max(now - 86400, (previous?.checked_at ?? now - tolerance) - 1), now, preferences);
      for (const kind of preferences.filter(kind => kind !== 'BOOKING_CREATED')) {
        const boundary = now + offsets[kind];
        await scan('date', boundary - tolerance + 1, boundary + 60, [kind]);
      }
      await db.prepare(`INSERT INTO booking_push_scan VALUES (?, ?)
        ON CONFLICT(uid) DO UPDATE SET checked_at=excluded.checked_at`).bind(uid, now).run();
    },
    async prepareDelivery(job, due) {
      const source = reader(job.uid);
      const booking = await source.get(job.booking);
      const schedule = booking && timing(booking, job.kind);
      if (!schedule?.eligible || schedule.due !== due || schedule.expires <= clock()) {
        return { booking, services: null };
      }
      const services = await source.services(booking.version);
      if (!services.length) throw new Error('Booking entries not ready');
      return { booking, services };
    },
    async deliver(job) {
      const now = clock();
      const lease = crypto.randomUUID();
      const keys = identity(job);
      const claimed = await db.prepare(`UPDATE booking_push_job SET lease=?, next_attempt=?, attempts=attempts+1
        WHERE ${jobKey} AND state='pending' AND attempts < 3 AND next_attempt <= ? AND due <= ? AND expires > ?
        RETURNING due, expires, attempts`).bind(lease, now + leaseSeconds, ...keys, now, now, now).first();
      if (!claimed) return;
      const finish = (state, retry = now) => db.prepare(`UPDATE booking_push_job SET state=?, lease=NULL, next_attempt=?
        WHERE ${jobKey} AND lease=?`).bind(state, retry, ...keys, lease).run();
      let provider;
      try {
        const { booking, services } = await (tasks ?? this).prepareDelivery(job, claimed.due);
        if (!services) {
          await finish('cancelled');
          if (booking) await this.refresh(job.uid, job.booking, booking);
          return;
        }
        const latest = await reader(job.uid).get(job.booking);
        const schedule = latest && timing(latest, job.kind);
        if (!schedule?.eligible || schedule.due !== claimed.due ||
            schedule.expires <= clock() || latest.starts !== booking.starts) {
          await finish('cancelled');
          if (latest) await this.refresh(job.uid, job.booking, latest);
          return;
        }
        if (latest.version !== booking.version) throw new Error('Booking changed during read');
        // Check the device and opt-in after Firestore, just before handing off to the provider.
        const device = await db.prepare(`SELECT d.endpoint, d.p256dh, d.auth FROM push_device d
          JOIN booking_push_preferences p USING(uid,device_id)
          JOIN booking_push_job j USING(uid,device_id,kind)
          WHERE d.uid=? AND j.booking=? AND d.device_id=? AND j.kind=? AND j.lease=?
            AND p.enabled_at ${job.kind === 'BOOKING_CREATED' ? '<' : '<='} ? AND ${active}`)
          .bind(...keys, lease, job.kind === 'BOOKING_CREATED' ? latest.createdMs : claimed.due * 1000,
            clock() - age, clock()).first();
        const ttl = claimed.expires - clock();
        if (!device || ttl <= 0) { await finish('cancelled'); return; }
        const tag = `${job.uid}:${job.booking}:${job.kind}`;
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tag));
        const topic = Array.from(new Uint8Array(digest).slice(0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
        provider = await send(env, device, {
          type: job.kind, title: titles[job.kind], uid: job.uid, booking: job.booking, tag: topic,
          body: `${latest.customer.slice(0, 100)} · ${appointmentTime.format(latest.starts * 1000)}\n${services.join(', ').slice(0, 240)}`,
        }, claimed.expires - clock(), topic, undefined, claimed.expires);
        if (provider.ok) { await finish('sent'); return; }
        if (provider.status === 404 || provider.status === 410) {
          await revokeDevice(db, job.uid, job.device_id, device.endpoint);
          return;
        }
      } catch {
        // No provider endpoint, token, UID or booking data in logs.
        console.warn('DEV appointment push attempt failed');
      }
      const retry = clock() + 15 * claimed.attempts;
      const retryable = !provider || provider.status === 429 || provider.status >= 500;
      const hint = Number(provider?.headers.get('Retry-After'));
      const next = Math.max(retry, Number.isFinite(hint) && hint > 0 ? clock() + hint : 0);
      await finish(retryable && claimed.attempts < 3 && next < claimed.expires ? 'pending' : 'failed', next);
    },
  };
}
