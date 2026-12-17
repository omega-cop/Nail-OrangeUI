// Appended to the existing Workbox worker only in an opted-in Staging build.
self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (payload?.type === 'nail-dev-test') {
    event.waitUntil(self.registration.showNotification('Nail Spa DEV', {
      body: 'Đây là thông báo thử. Không có dữ liệu lịch hẹn.',
      icon: '/pwa-dev-brand-v1-192x192.png',
      tag: 'nail-dev-test',
      data: { type: 'nail-dev-test' },
    }));
    return;
  }
  if (!['BOOKING_CREATED', 'BOOKING_REMINDER_24H', 'BOOKING_REMINDER_2H'].includes(payload?.type)
    || typeof payload.uid !== 'string' || !payload.uid || payload.uid.length > 128
    || typeof payload.booking !== 'string' || !/^[\w.-]{1,128}$/.test(payload.booking)
    || !/^[a-f0-9]{32}$/.test(payload.tag) || typeof payload.title !== 'string' || typeof payload.body !== 'string') return;
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body, icon: '/pwa-dev-brand-v1-192x192.png', tag: payload.tag,
    data: { type: 'nail-booking', uid: payload.uid, booking: payload.booking },
  }));
});

self.addEventListener('notificationclick', event => {
  const data = event.notification.data;
  if (data?.type !== 'nail-dev-test' && data?.type !== 'nail-booking') return;
  event.notification.close();
  event.waitUntil((async () => {
    const [existing] = await appWindows();
    if (existing) {
      if (data.type === 'nail-booking') existing.postMessage(data);
      await existing.focus();
    } else {
      const url = new URL(self.registration.scope);
      if (data.type === 'nail-booking') url.hash = new URLSearchParams({ booking: data.booking, owner: data.uid }).toString();
      await self.clients.openWindow(url.href);
    }
  })());
});
