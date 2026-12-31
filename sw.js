// 앱 화면 파일만 저장해 인터넷 없이도 열리게 합니다. 그림은 앱이 기기 저장소에 따로 보관합니다.
const V = 'pin-drawer-v1.0.1';
const SHELL = ['./', 'index.html', 'style.css', 'js/app.js', 'js/store.js', 'js/drive.js', 'js/importer.js', 'js/util.js', 'js/lock.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pin-drawer-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c))); } return r; })
    .catch(() => caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || Response.error())));
});
