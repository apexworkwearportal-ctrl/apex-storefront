/* Apex Admin service worker. Served from /admin/sw.js: under the admin path, so no browser lets it
 * claim a scope wider than /admin/ (even if a script on a shop page tried to register it).
 * Registered by components/admin/shell/PwaRegister.js with scope "/admin/" on admin pages only, so
 * the customer shop is never controlled by it.
 * - Signing out deletes the kept page copies (message "apex-signout" from PwaRegister).
 *
 * - Pages: network first. A copy of an admin page is kept only so the app can still open when the
 *   network drops; it is never used while the network answers. The admin HTML holds no data (every
 *   figure is loaded from /api/admin/* with the sign-in token).
 * - Never cached: /api/ anything, any request with an Authorization header, anything that isn't a
 *   same-origin GET page load, and responses marked no-store or private.
 * - Push: shows the alert (order code + first name only), sets the app icon badge to the number of
 *   alerts showing; a tap opens that alert's admin page (same-site /admin pages only).
 */
const CACHE = "apex-admin-pages-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("apex-admin-") && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const isAdminPath = (p) => p === "/admin" || p.startsWith("/admin/");

function cacheable(req, res) {
  if (!res || !res.ok || res.type !== "basic" || res.redirected) return false;
  const cc = (res.headers.get("cache-control") || "").toLowerCase();
  if (cc.includes("no-store") || cc.includes("private")) return false;
  return !res.headers.has("set-cookie");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.mode !== "navigate") return; // only page loads; the browser does the rest
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || !isAdminPath(url.pathname)) return;
  if (req.headers.has("authorization")) return;
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (cacheable(req, res)) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE).then((c) => c.put(url.pathname, copy)).catch(() => {}));
      }
      return res;
    } catch (err) {
      const hit = (await caches.match(url.pathname, { cacheName: CACHE })) || (await caches.match("/admin", { cacheName: CACHE }));
      if (hit) return hit;
      return new Response(
        "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><title>Apex Admin</title>" +
          "<body style='font:15px system-ui;padding:32px;text-align:center;color:#1c1c1e;background:#f2f2f7'>" +
          "<h1 style='font-size:20px'>You're offline</h1><p>Apex Admin needs the internet. Try again when you're connected.</p>",
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
      );
    }
  })());
});

// ---------------------------------------------------------------------------------------------
// Push alerts

const safeUrl = (href) => {
  try {
    const u = new URL(String(href || "/admin"), self.location.origin);
    return u.origin === self.location.origin && isAdminPath(u.pathname) ? u.pathname + u.search + u.hash : "/admin";
  } catch {
    return "/admin";
  }
};

async function syncBadge() {
  try {
    const shown = await self.registration.getNotifications();
    if (shown.length && self.navigator.setAppBadge) await self.navigator.setAppBadge(shown.length);
    else if (self.navigator.clearAppBadge) await self.navigator.clearAppBadge();
  } catch { /* badges are a nicety */ }
}

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: event.data ? event.data.text() : "" }; }
  const title = String(data.title || "Apex Admin").slice(0, 120);
  event.waitUntil((async () => {
    await self.registration.showNotification(title, {
      body: String(data.body || "").slice(0, 160),
      tag: String(data.tag || "apex-admin"),
      data: { url: safeUrl(data.url) },
      icon: "/admin-icons/icon-192.png",
      badge: "/admin-icons/icon-192.png",
      timestamp: Date.now(),
    });
    await syncBadge();
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeUrl(event.notification.data && event.notification.data.url);
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = wins.find((w) => { try { return isAdminPath(new URL(w.url).pathname); } catch { return false; } });
    if (open) {
      await open.focus();
      try { await open.navigate(url); } catch { open.postMessage({ type: "apex-open", url }); }
    } else {
      await self.clients.openWindow(url);
    }
    await syncBadge();
  })());
});

self.addEventListener("notificationclose", (event) => { event.waitUntil(syncBadge()); });

// The page tells us which alerts were read (close them), or that the admin signed out (forget the
// kept page copies, so the next person on this device gets nothing of the admin offline).
self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (event.origin && event.origin !== self.location.origin) return;
  if (msg.type === "apex-signout") {
    event.waitUntil(caches.delete(CACHE).catch(() => false));
    return;
  }
  if (msg.type === "apex-read" && Array.isArray(msg.ids)) {
    event.waitUntil((async () => {
      const shown = await self.registration.getNotifications();
      shown.filter((n) => msg.ids.includes(n.tag)).forEach((n) => n.close());
      await syncBadge();
    })());
  }
});
