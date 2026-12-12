/* Offline shell: the programme, words and photo link work with no signal.
   Live data (/api/*) is never cached. Bump VERSION when files change. */
var VERSION = "ckc-v49";
var SHELL = ["./", "index.html", "styles.css", "spark.css", "data.js", "app.js", "photos.js", "live.js", "tree.js", "spark.js", "topup.js", "globe.js", "globe.css", "tour.js", "tvsound.js", "sleigh.js", "ears.js", "vendor/qrcode.js",
  "art/garland-t.png", "art/orn-keys.png", "art/piano-grill-t.png", "icons/icon.svg", "icons/favicon-32.png", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  /* the tablet games, so a tablet can reopen them with no Wi-Fi */
  "zones.js", "games/applause.css", "games/applause.html", "games/applause.js", "games/charades.css", "games/charades.html", "games/charades.js", "games/index.css", "games/index.html", "games/index.js", "games/numbers.js", "games/quest.css", "games/quest.html", "games/quest.js", "games/rfid.js", "games/stickers.html", "games/stickers.js", "games/style.css", "games/tune.css", "games/tune.html", "games/tune.js", "games/zone.css", "games/zone.html", "games/zone.js"];
/* Cloudflare serves /x.html as a redirect to /x; a redirected response can't be replayed from the cache for a page,
   so keep a clean copy, and look a page up under either form of its address. */
function clean(r) {
  if (!r.redirected) return Promise.resolve(r);
  return r.blob().then(function (b) { return new Response(b, { status: r.status, statusText: r.statusText, headers: r.headers }); });
}
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    // one missing file must not stop the rest from being kept
    return Promise.all(SHELL.map(function (u) {
      return fetch(u, { credentials: "same-origin" }).then(function (r) { if (r.ok) return clean(r).then(function (x) { return c.put(u, x); }); }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function fromCache(req) {
  var url = new URL(req.url), p = url.pathname;
  var alt = /\.html$/.test(p) ? p.slice(0, -5) : (/\/$/.test(p) ? p + "index.html" : p + ".html");
  return caches.match(req, { ignoreSearch: true }).then(function (r) {
    return r || caches.match(alt, { ignoreSearch: true });
  }).then(function (r) {
    return r || (req.mode === "navigate" && p.indexOf("/games/") === 0 ? caches.match("/games/index.html") : null);
  }).then(function (r) { return r || caches.match("index.html"); });
}
self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.indexOf("/api/") === 0) return;
  // Network first so last-minute programme edits show up; cache when offline.
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var copy = r.clone(); clean(copy).then(function (x) { return caches.open(VERSION).then(function (c) { return c.put(e.request, x); }); }).catch(function () {}); }
    return r;
  }).catch(function () { return fromCache(e.request); }));
});

/* a tap on the low-spirit notification opens the Play tab (in the open page if there is one) */
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || "/#play";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { var c = list[i]; if ("focus" in c) { c.postMessage({ open: "play" }); return c.focus(); } }
    return self.clients.openWindow ? self.clients.openWindow(url) : null;
  }));
});
