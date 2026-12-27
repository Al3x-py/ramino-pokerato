self.addEventListener('push', event => {
  if (!event.data) return;
  const { title, body, url } = event.data.json();
  event.waitUntil(self.registration.showNotification(title || 'Ramino Pokerato', {
    body, data: { url }, icon: '/assets/pwa-192x192.png'
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  if (target.origin !== self.location.origin || target.pathname !== '/') return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const game = windows.find(client => new URL(client.url).pathname === '/');
    if (!game) return self.clients.openWindow(target.href);
    await game.focus();
    if (target.searchParams.has('bonus')) game.postMessage({ type: 'BONUS_READY' });
    else if (target.searchParams.has('room')) await game.navigate(target.href);
  })());
});
