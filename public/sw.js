
self.addEventListener("push", event => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {
      title: "La Botanería",
      body: event.data ? event.data.text() : ""
    };
  }

  const title = data.title || "La Botanería";

  const options = {
    body: data.body || "¡Tenemos noticias para ti!",
    icon: "/logo.png",
    badge: "/logo.png",
    tag: data.tag || "botaneria",
    data: {
      url: "/"
    }
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(windows => {
      const existing = windows.find(
        windowClient =>
          new URL(windowClient.url).origin === self.location.origin
      );

      if (existing) {
        return existing.focus();
      }

      return clients.openWindow("/");
    })
  );
});
