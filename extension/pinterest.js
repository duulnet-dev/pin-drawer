/* 그림 위에 마우스를 올리면 [핀 서랍 추가] 단추가 나옵니다. 핀터레스트 자체 단추(위쪽 저장, 아래쪽 공유)를 가리지 않게 그 위에 둡니다. */
const idOf = u => /\/pin\/(?:[^/?#]*--)?(\d{5,})/.exec(u || '')?.[1] || '';
const host = document.createElement('div'); host.id = 'pin-drawer-add'; const root = host.attachShadow({ mode: 'closed' });
root.innerHTML = `<style>
button{position:fixed;z-index:2147483000;transform:translate(-50%,-100%);font:600 14px/1 system-ui,'Malgun Gothic',sans-serif;height:36px;padding:0 16px;border:0;border-radius:18px;background:#111;color:#fff;cursor:pointer;white-space:nowrap}
button:hover{background:#333}button:focus-visible{outline:3px solid #fff}button[data-s=in]{background:#fff;color:#111}button[data-s=busy]{cursor:progress}[hidden]{display:none!important}
p{position:fixed;z-index:2147483001;left:50%;bottom:32px;transform:translateX(-50%);margin:0;max-width:min(90vw,520px);padding:14px 20px;border-radius:12px;background:#111;color:#fff;font:500 15px/1.5 system-ui,'Malgun Gothic',sans-serif;word-break:keep-all}
</style><button hidden></button><p hidden role="status"></p>`;
const btn = root.querySelector('button'), box = root.querySelector('p'), put = () => { if (!host.isConnected) document.documentElement.append(host); };
let cur = null, tt; const state = new Map();
const toast = m => { put(); box.textContent = m; box.hidden = false; clearTimeout(tt); tt = setTimeout(() => { box.hidden = true; }, 5000); };
const LABEL = { '': '핀 서랍 추가', busy: '담는 중', in: '핀 서랍에 있음' };
const paint = () => { if (!cur) { btn.hidden = true; return; } const s = state.get(cur.id) || ''; btn.dataset.s = s; btn.textContent = LABEL[s]; const r = cur.el.getBoundingClientRect(), x = Math.min(innerWidth - 80, Math.max(80, r.left + r.width / 2)), y = Math.min(innerHeight - 20, r.bottom - (r.height > 130 ? 56 : 8)); btn.hidden = r.bottom < 40 || r.top > innerHeight || y < 40; btn.style.left = x + 'px'; btn.style.top = y + 'px'; };
const biggest = e => { let m = null, a = 0; for (const i of e.querySelectorAll('img,video')) { const r = i.getBoundingClientRect(), s = r.width * r.height; if (s > a) { a = s; m = i; } } return a > 9000 ? m : null; };
/* 마우스 아래의 핀 찾기: 목록의 핀이거나, 핀을 크게 연 화면의 그림 */
function find(t) {
  const card = t.closest('[data-test-id="pin"],[data-test-id="pinWrapper"],[data-grid-item]'), a = t.closest('a[href*="/pin/"]') || card?.querySelector('a[href*="/pin/"]');
  if (a) { const el = biggest(card || a), id = idOf(a.getAttribute('href')); return el && id ? { id, el } : null; }
  const id = idOf(location.pathname); if (!id) return null; let n = t; for (let i = 0; i < 7 && n && n !== document.body; i++, n = n.parentElement) { const el = n.matches('img,video') ? n : biggest(n); if (el) { const r = el.getBoundingClientRect(); return r.width > 260 && r.height > 200 ? { id, el } : null; } } return null;
}
const ask = m => { try { return chrome.runtime.sendMessage(m); } catch { return Promise.reject(new Error('reload')); } };
let lx = 0, ly = 0;
document.addEventListener('pointerover', e => {
  if (e.target === host || !(e.target instanceof Element)) return; lx = e.clientX; ly = e.clientY; const f = find(e.target);
  if (!f) { if (cur) { const r = cur.el.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { cur = null; paint(); } } return; }
  if (f.el === cur?.el && f.id === cur.id) return; cur = f; put(); paint(); if (!state.has(f.id)) ask({ t: 'have', id: f.id }).then(r => { if (r?.has && !state.get(f.id)) { state.set(f.id, 'in'); paint(); } }).catch(() => {});
}, { passive: true });
addEventListener('scroll', () => { if (!cur) return; const t = cur.el.isConnected && document.elementFromPoint(lx, ly); if (!t) cur = null; else if (t !== host) cur = find(t); paint(); }, { passive: true, capture: true }); addEventListener('resize', paint);
/* 핀 페이지는 이 화면에서 읽어야 로그인한 모습 그대로 옵니다. */
async function read(id) {
  const r = await fetch(`/pin/${id}/`, { credentials: 'same-origin' }); if (!r.ok) return null; const { readPin } = await import(chrome.runtime.getURL('pin.js')); return readPin(await r.text(), id);
}
btn.addEventListener('click', async e => {
  e.preventDefault(); e.stopPropagation(); if (!e.isTrusted || !cur) return; const id = cur.id; if (state.get(id) === 'busy') return; if (state.get(id) === 'in') return toast('이미 핀 서랍에 있는 그림입니다.');
  state.set(id, 'busy'); paint();
  try {
    const p = await read(id).catch(() => null), r = await ask({ t: 'add', id, p }); if (r?.err || !r) throw new Error(r?.err || ''); state.set(id, 'in');
    toast(r.same ? '이미 핀 서랍에 있는 그림입니다.' : r.up ? '담았습니다. 분야와 이름을 정하고 있습니다.' : '담아 두었습니다. 핀 서랍을 열면 저절로 올라갑니다.');
  } catch (x) { state.delete(id); toast(/reload|context invalidated/i.test(x.message) ? '확장 프로그램이 바뀌었습니다. 이 화면을 새로고침해 주세요.' : (x.message || '담지 못했습니다.') + ' 잠시 뒤 다시 눌러 주세요.'); }
  paint();
});
chrome.runtime.onMessage.addListener(m => { if (m.t === 'done') toast(m.fail ? '그림을 읽지 못해 넣지 못했습니다.' : m.same ? '이미 핀 서랍에 있는 그림입니다.' : `${m.f} 분야에 넣었습니다: ${m.n}`); });
