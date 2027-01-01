// 앱 화면 파일만 저장해 인터넷 없이도 열리게 합니다. 그림은 앱이 기기 저장소에 따로 보관합니다.
const V = 'pin-drawer-v1.2.2';
// 그림을 알아보는 파일(약 60MB)은 처음 쓸 때 한 번만 받아 따로 둡니다. ai/ 안의 파일을 바꾸면 이 이름도 바꿉니다.
const AI = 'pin-ai-1';
const SHELL = ['./', 'index.html', 'style.css', 'js/app.js', 'js/store.js', 'js/drive.js', 'js/importer.js', 'js/util.js', 'js/lock.js', 'js/inbox.js', 'js/ai.js', 'js/eye.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith('pin-drawer-') && k !== V) || (k.startsWith('pin-ai-') && k !== AI)).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const at = new URL(e.request.url);
  if (e.request.method === 'POST' && at.origin === location.origin && at.pathname.endsWith('/share')) return e.respondWith(shared(e.request));
  if (e.request.method === 'GET' && at.origin === location.origin && at.pathname.includes('/ai/')) return e.respondWith(caches.open(AI).then(async c => await c.match(at.pathname) || fetch(e.request).then(async r => { if (r.ok) await c.put(at.pathname, r.clone()).catch(() => {}); return r; })));
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c))); } return r; })
    .catch(() => caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || Response.error())));
});
// 휴대폰의 공유 메뉴로 받은 그림과 주소를 적어 두고 앱을 엽니다.
async function shared(req) {
  try {
    const f = await req.formData(), c = await caches.open('pin-share'), t = Date.now(), text = ['title', 'text', 'url'].map(k => f.get(k) || '').join('\n');
    const files = f.getAll('img').filter(x => x && x.size); let n = 0;
    for (const x of files) await c.put(`share-${t}-${n++}`, new Response(x, { headers: { 'Content-Type': x.type || 'image/jpeg', 'x-text': encodeURIComponent(text.slice(0, 1500)) } }));
    if (!n) await c.put(`share-${t}-t`, new Response('', { headers: { 'x-text': encodeURIComponent(text.slice(0, 1500)) } }));
  } catch {}
  return Response.redirect('./?shared', 303);
}
