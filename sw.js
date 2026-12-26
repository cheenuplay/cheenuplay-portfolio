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

  // Always use real PNG icons (SVG icons silently fail on Android/Windows Chrome!)
  const icon = typeof data.icon === "string" && data.icon.endsWith(".png") ? data.icon : "/icon-192.png";
  const badge = typeof data.badge === "string" && data.badge.endsWith(".png") ? data.badge : "/badge-96.png";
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

  // Fallback to minimal notification if the OS rejects icon/badge/vibrate options
  event.waitUntil(
    self.registration
      .showNotification(title, options)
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
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
