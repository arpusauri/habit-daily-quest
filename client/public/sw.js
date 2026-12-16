self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));

self.addEventListener("push", event => {
  const { title, body, kind, tag } = event.data.json();
  event.waitUntil(self.registration.showNotification(title, {
    body, tag: tag || kind, icon: "/pwa-192x192.png?v=3",
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true })
    .then(windows => windows.length ? windows[0].focus() : self.clients.openWindow("/")));
});
