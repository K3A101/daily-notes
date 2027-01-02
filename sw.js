// Service worker: keeps a copy of the app's own files, so it also opens without internet.
// It never sees journal entries; those stay in localStorage.
//
// The newest version of the page always comes first. The copy is only used when there is no
// connection, or when the connection takes too long.
const CACHE = 'daily-notes';
const PAGE = new URL('templates/index.html', self.registration.scope).href;
const PATIENCE = 3000;

const withoutSearch = (address) => address.split(/[?#]/)[0];
const fromNetwork = (address) => fetch(address, { cache: 'no-cache' });

// Everything the page links to with ../ belongs to the app
const filesIn = (html) => [...html.matchAll(/(?:src|href)="(\.\.\/[^"]+)"/g)].map((match) => new URL(match[1], PAGE).href);

// Stores the page together with all its files. The page goes last, so a
// half-finished update never replaces a complete copy.
async function storePage(response) {
  if (!response.ok) return;
  const cache = await caches.open(CACHE);
  const files = filesIn(await response.clone().text());
  const stored = (await cache.keys()).map((request) => request.url);
  await cache.addAll(files.filter((file) => !stored.includes(file)).map((file) => new Request(file, { cache: 'reload' })));
  await cache.put(PAGE, response);
  await Promise.all(stored.filter((file) => file !== PAGE && !files.includes(file)).map((file) => cache.delete(file)));
}

// Only updates files that are already part of the copy
async function storeFile(address, response) {
  const cache = await caches.open(CACHE);
  if (response.ok && await cache.match(address)) await cache.put(address, response);
}

async function respond(event, address, isPage) {
  const copy = await (await caches.open(CACHE)).match(address);
  // A file with a version number never changes, so its copy is always right
  if (copy && /\?v=\d+$/.test(address)) return copy;
  const network = fromNetwork(event.request.url);
  const toStore = network.then((response) => response.clone());
  event.waitUntil(toStore.then((response) => (isPage ? storePage(response) : storeFile(address, response))).catch(() => {}));
  if (!copy) return network;
  const tooSlow = new Promise((resolve) => { setTimeout(resolve, PATIENCE, copy); });
  return Promise.race([network.then((response) => (response.ok ? response : copy), () => copy), tooSlow]);
}

self.addEventListener('install', (event) => {
  event.waitUntil(fromNetwork(PAGE).then(storePage).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode !== 'navigate') {
    event.respondWith(respond(event, request.url, false));
  } else if (withoutSearch(request.url) === PAGE) {
    event.respondWith(respond(event, PAGE, true));
  } else {
    // Other addresses, such as the start page that forwards to the journal
    event.respondWith(fetch(request).catch(() => Response.redirect(PAGE)));
  }
});
