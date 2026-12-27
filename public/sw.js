// Offline reading. Everything is fetched from the network first; the saved copy is used only when the
// network itself fails. Writes are never intercepted, so nothing can be recorded while offline.
const STATIC = "tripshare-static-v3";
const PAGES = "tripshare-pages-v3";
const DATA = "tripshare-data-v3";
const META = "tripshare-meta-v3";
const APP_ASSETS = [
  "/manifest.webmanifest",
  "/favicon.svg",
  "/app-icon-180.png",
  "/app-icon-192.png",
  "/app-icon-512.png",
];
const DATA_PATHS = ["/api/trips", "/api/me", "/api/preferences", "/api/workspace"];
const SPACE_KEYS = ["space", "group", "simple", "activity", "tab", "view", "new", "invite"];

const shellKey = (url) => (SPACE_KEYS.some((key) => url.searchParams.has(key)) ? "/__shell-space" : "/__shell-home");
const usable = (response) => response.ok && response.type !== "opaque" && !response.redirected;

async function keep(name, key, response) {
  const headers = new Headers(response.headers);
  headers.set("X-Saved-At", new Date().toISOString());
  const body = await response.blob();
  const cache = await caches.open(name);
  await cache.put(key, new Response(body, { status: response.status, headers }));
}

async function tell(clientId, message) {
  const client = clientId && (await self.clients.get(clientId));
  if (client) client.postMessage(message);
}

async function page(request) {
  const url = new URL(request.url);
  try {
    const response = await fetch(request);
    if (usable(response)) {
      await keep(PAGES, shellKey(url), response.clone());
      await keep(PAGES, url.href, response.clone());
    }
    return response;
  } catch (error) {
    const cache = await caches.open(PAGES);
    const saved = (await cache.match(url.href, { ignoreVary: true })) || (await cache.match(shellKey(url), { ignoreVary: true }));
    if (saved) return saved;
    throw error;
  }
}

async function data(event) {
  try {
    const response = await fetch(event.request);
    if (response.status === 200 && usable(response)) await keep(DATA, event.request.url, response.clone());
    if (response.ok || response.status === 304) event.waitUntil(tell(event.clientId, { type: "online" }));
    return response;
  } catch (error) {
    const saved = await (await caches.open(DATA)).match(event.request.url, { ignoreVary: true });
    if (!saved) throw error;
    const headers = new Headers(saved.headers);
    headers.set("X-Offline-Copy", headers.get("X-Saved-At") || "");
    event.waitUntil(tell(event.clientId, { type: "offline-copy", at: headers.get("X-Saved-At") }));
    return new Response(saved.body, { status: 200, headers });
  }
}

async function asset(request) {
  const saved = await caches.match(request, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(request);
  if (usable(response)) await keep(STATIC, request.url, response.clone());
  return response;
}

async function forget() {
  await Promise.all([caches.delete(PAGES), caches.delete(DATA), caches.delete(META)]);
}

/** Save what is needed to open the app offline, after a signed-in page has loaded. */
async function prepare(account, urls) {
  const meta = await caches.open(META);
  const owner = await meta.match("/__account");
  // Another account must never see what was saved for the previous one.
  if (owner && (await owner.text()) !== account) await forget();
  await (await caches.open(META)).put("/__account", new Response(account));
  const save = async (path) => {
    try {
      const target = new URL(path, self.location.origin);
      if (target.origin !== self.location.origin) return;
      const response = await fetch(target.href, { cache: "no-store", redirect: "manual", credentials: "same-origin" });
      if (!usable(response)) return;
      if (DATA_PATHS.includes(target.pathname)) await keep(DATA, target.href, response);
      else {
        await keep(PAGES, shellKey(target), response.clone());
        await keep(PAGES, target.href, response);
      }
    } catch {}
  };
  await Promise.all(["/", "/?tab=expenses", "/api/trips?audit=0", "/api/me", "/api/preferences", "/api/workspace", ...urls].map(save));
  try {
    const list = await (await fetch("/asset-list.json", { cache: "no-store" })).json();
    const cache = await caches.open(STATIC);
    const have = (await cache.keys()).map((request) => new URL(request.url).pathname);
    await Promise.all([...APP_ASSETS, ...list].filter((path) => !have.includes(path)).map((path) => cache.add(path).catch(() => {})));
    // Drop files left over from earlier releases.
    for (const path of have) if (path.startsWith("/assets/") && !list.includes(path)) await cache.delete(path);
  } catch {}
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((cache) => cache.addAll(APP_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => ![STATIC, PAGES, DATA, META].includes(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const message = event.data;
  if (message?.type === "prepare" && typeof message.account === "string") event.waitUntil(prepare(message.account, message.urls || []));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/cdn-cgi/") || url.pathname.startsWith("/signout")) {
    event.waitUntil(forget());
    return;
  }
  if (event.request.mode === "navigate") {
    if (url.pathname === "/") event.respondWith(page(event.request));
    return;
  }
  // The sign-in check asks without following redirects; it has to reach the real server.
  if (event.request.redirect === "manual") return;
  if (DATA_PATHS.includes(url.pathname)) {
    event.respondWith(data(event));
    return;
  }
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/fonts/") || APP_ASSETS.includes(url.pathname)) {
    event.respondWith(asset(event.request));
  }
});
