/* 핀 서랍 창과 이 확장 프로그램 사이의 심부름꾼 */
const HERE = location.origin, wait = new Map(); let ready = false;
const send = m => chrome.runtime.sendMessage(m).catch(() => {}), say = m => postMessage({ to: 'pin-app', ...m }, HERE);
addEventListener('message', e => {
  if (e.source !== window || e.origin !== HERE || e.data?.to !== 'pin-ext') return; const m = e.data;
  if (m.t === 'ready') { ready = true; say({ t: 'hello' }); send({ t: 'app' }); }
  if (m.t === 'got') { wait.get(m.k)?.({ ok: true, on: !!m.on }); wait.delete(m.k); }
  if (m.t === 'have') send({ t: 'pins', pins: m.pins, links: m.links, check: m.check }); if (m.t === 'aigot') { wait.get('ai')?.({ ok: true }); wait.delete('ai'); } if (m.t === 'done') send({ t: 'done', k: m.k, same: m.same, fail: m.fail, f: m.f, n: m.n });
});
chrome.runtime.onMessage.addListener((m, s, reply) => {
  if (m.t === 'linkdone') { say({ t: 'linkdone', id: m.id }); return; } if (m.t !== 'pin' && m.t !== 'ai') return; if (!ready) { reply({ ok: false }); return; }
  if (m.t === 'ai') { wait.set('ai', reply); setTimeout(() => { if (wait.get('ai') === reply) { wait.delete('ai'); reply({ ok: false }); } }, 15000); say({ t: 'ai', r: m.r, left: m.left }); return true; }
  const u = Uint8Array.from(atob(m.data), c => c.charCodeAt(0)); wait.set(m.k, reply); setTimeout(() => { if (wait.delete(m.k)) reply({ ok: false }); }, 15000);
  say({ t: 'pin', k: m.k, pin: m.pin, h: m.h, created: m.created, title: m.title, ai: m.ai, link: m.link, blob: new Blob([u], { type: m.type }) }); return true;
});
document.addEventListener('visibilitychange', () => { if (ready && document.visibilityState === 'visible') send({ t: 'app' }); });
