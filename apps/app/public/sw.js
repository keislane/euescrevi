// Service worker do Eu escrevi: só recebe push e abre o app ao tocar na notificação.
self.addEventListener('push', (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch (e) {}
  event.waitUntil(
    self.registration.showNotification(d.titulo || 'Eu escrevi', {
      body: d.corpo || '',
      data: { link: d.link || null },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((abertas) => {
      for (const c of abertas) {
        if ('focus' in c) {
          c.postMessage({ link: event.notification.data && event.notification.data.link });
          return c.focus();
        }
      }
      return self.clients.openWindow('/');
    }),
  );
});
