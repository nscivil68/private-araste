const CACHE_NAME = 'arasteh-shell-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || 'اعلان جدید آراسته';
  const options = {
    body: payload.body || 'یک اعلان جدید برای شما ارسال شده است.',
    icon: '/arasteh-logo.png',
    badge: '/arasteh-logo.png',
    tag: payload.id || 'arasteh-notification',
    renotify: true,
    dir: 'rtl',
    lang: 'fa',
    data: { url: payload.url || '/?notifications=1', id: payload.id },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || '/?notifications=1', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((client) => 'focus' in client);
    if (existing) {
      await existing.focus();
      if ('navigate' in existing) await existing.navigate(targetUrl);
      return;
    }
    await self.clients.openWindow(targetUrl);
  })());
});
