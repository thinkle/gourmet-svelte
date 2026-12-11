// Only for timer notifications: Android shows notifications through a
// service worker. There is no fetch handler, so nothing is cached and every
// request goes to the network exactly as it would without this worker.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const page = pages.find((client) => "focus" in client);
    if (page) return page.focus();
    return self.clients.openWindow("/");
  })());
});
