// Service worker: network first (instant updates), cache as offline fallback.
const CACHE = 'piggle-v74';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest',
  'icons/piggle3-180.png', 'icons/piggle3-192.png', 'icons/piggle3-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then(r => r || caches.match('index.html')))
  );
});

// Notificação do dia 1 (enviada pelo Supabase). O título aparece a negrito no iPhone.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Piggle', {
    body: d.body || 'Atualizar contas do mês', icon: 'icons/piggle3-192.png', badge: 'icons/piggle3-192.png', data: { url: d.url || './' }
  }));
});

// Tocar na notificação abre a Piggle na Home (se já estiver aberta, volta à Home).
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list[0];
    if (c) { c.postMessage({ go: 'home' }); return c.focus(); }
    return self.clients.openWindow(new URL(e.notification.data?.url || './', self.registration.scope).href);
  }));
});
