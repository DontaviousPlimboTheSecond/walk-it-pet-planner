// Offline copy of the planner. The page comes from the network when there is signal (so updates show at once)
// and from the saved copy when there is not. Art files are named by content, so a saved one never goes stale.
const CACHE = 'walk-it-pet-planner-v1';
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(['./', 'manifest.webmanifest', 'icon-192.png'])));
});
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
// Saved files that cannot be read count as not there.
const saved = key => caches.match(key).catch(() => {});
// Saving happens on the side: a full phone or a slow disk must never hold up the page.
const save = (event, key, response) => {
  if (response.ok) {
    const copy = response.clone();
    event.waitUntil(caches.open(CACHE).then(cache => cache.put(key, copy)).catch(() => {}));
  }
  return response;
};
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.includes('/art/')) {
    event.respondWith(saved(request).then(hit => hit || fetch(request).then(response => save(event, request, response))));
    return;
  }
  // Only the planner is kept as the offline page, not another file someone opens directly.
  const home = new URL('./', self.location).pathname;
  const key = request.mode === 'navigate' && [home, home + 'index.html'].includes(url.pathname) ? './' : request;
  // A small page counts as arrived once all of it has, so a signal that dies halfway falls back to the saved copy.
  // A big one (over 1 MB) is shown as it comes in: waiting for all of it would leave slow phones on the saved copy.
  const network = fetch(request).then(async response => {
    if ((response.status === 429 || response.status >= 500) && await saved(key)) throw new Error('The site has a problem: use the saved copy');
    if (!(response.headers.get('content-length') > 1e6)) await response.clone().arrayBuffer();
    return save(event, key, response);
  });
  const slow = new Promise((_, reject) => setTimeout(reject, 4000));
  event.respondWith(Promise.race([network, slow]).catch(async () => (await saved(key)) || network));
  event.waitUntil(network.catch(() => {}));
});
