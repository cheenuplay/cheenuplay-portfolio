self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {
    title: "Chaos Alert",
    body: "Something goofy happened.",
    url: "/",
    icon: "/icon-192.png",
    badge: "/badge-96.png",
    tag: `chaos-${Date.now()}`,
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        data = { ...data, ...parsed };
      }
    }
  } catch {
    try {
      if (event.data) data.body = event.data.text();
    } catch {}
  }

  // Always use real local PNG icons (no external image links needed!)
  const icon = "/icon-192.png";
  const badge = "/badge-96.png";
  const title = data.title || "Chaos Alert";
  const options = {
    body: data.body || "",
    icon,
    badge,
    tag: data.tag || `chaos-${Date.now()}`,
    renotify: true,
    vibrate: [150, 80, 150],
    data: { url: data.url || "/" },
  };
  if (typeof data.image === "string" && data.image.startsWith("/") && !data.image.startsWith("//")) {
    options.image = data.image;
  }

  event.waitUntil(
    self.registration
      .showNotification(title, options)
      .catch(() => {
        const simple = { ...options };
        delete simple.image;
        return self.registration.showNotification(title, simple);
      })
      .catch(() =>
        self.registration.showNotification(title, {
          body: data.body || "",
          data: { url: data.url || "/" },
        })
      )
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || "/";

  // Call clients.openWindow directly (no async wrapper!) so browsers preserve the click gesture
  const isExternal = targetUrl.startsWith("https://") || targetUrl.startsWith("http://");
  if (isExternal) {
    event.waitUntil(self.clients.openWindow(targetUrl));
    return;
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client && client.url.startsWith(self.location.origin)) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
