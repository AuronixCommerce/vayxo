const CACHE = "vayrox-shell-v2";
const offline =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · VAYROX</title><style>body{background:#101022;color:#fff;font:16px/1.6 system-ui;display:grid;place-content:center;min-height:92vh;padding:0 9vw}small{color:#c4b4ff;letter-spacing:.1em}a{display:inline-block;background:#fff;color:#141328;border-radius:25px;text-decoration:none;padding:12px 24px;margin-top:16px;width:fit-content}</style><small>VAYROX.online</small><h1>You’re offline</h1><p>Reconnect to see your latest posts and messages.</p><a href="">Try again</a></html>';
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.put(
          "/offline",
          new Response(offline, {
            headers: { "Content-Type": "text/html;charset=utf-8" },
          }),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("vayrox-shell-") && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (
    req.method !== "GET" ||
    req.mode !== "navigate" ||
    new URL(req.url).origin !== self.location.origin
  )
    return;
  event.respondWith(
    fetch(req).catch(
      async () =>
        (await caches.match("/offline")) ||
        new Response(offline, {
          headers: { "Content-Type": "text/html;charset=utf-8" },
        }),
    ),
  );
});
