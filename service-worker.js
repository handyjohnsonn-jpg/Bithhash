/* BitHash Capital production PWA service worker.
 * Authenticated HTML, API responses, wallet traffic and financial data are never cached.
 * Android and iOS are PWA-only; native mobile binaries are never served by this worker.
 */
const VERSION = "bithash-pwa-v9";
const STATIC_CACHE = `${VERSION}-static`;
const STATIC_ASSETS = [
  "/manifest.json",
  "/index.html",
  "/pwa-ui.js",
  "/mobile-pwa-download.js",
  "/resources/bithash-logo.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== STATIC_CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isSensitiveRequest(request) {
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return true;
  if (request.method !== "GET") return true;
  if (url.pathname.startsWith("/api/")) return true;
  if (/login|signup|account|dashboard|deposit|withdraw|transaction|wallet|admin|kyc|security|verification/i.test(url.pathname)) return true;
  return false;
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (isSensitiveRequest(request)) return;
  const url = new URL(request.url);

  // Never allow mobile native package requests to be satisfied by a cached
  // object or redirected through the PWA shell.
  if (/\.apk(?:[?#]|$)|\.ipa(?:[?#]|$)|play\.google\.com|apps\.apple\.com|api\/apps\/download\/(?:android|ios)/i.test(request.url)) {
    event.respondWith(new Response("Mobile native applications are not served. Install the BitHash PWA from the website.", {
      status: 410,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    }));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(request, { cache: "no-store" }).catch(() => caches.match("/index.html")));
    return;
  }

  if (["/manifest.json", "/pwa-ui.js", "/mobile-pwa-download.js", "/resources/bithash-logo.png"].includes(url.pathname)) {
    event.respondWith(fetch(request, { cache: "no-store" }).catch(() => caches.match(request)));
  }
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});
