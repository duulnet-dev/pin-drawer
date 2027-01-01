/* 받은 그림함. 크롬 단추([핀 서랍 추가])와 휴대폰 공유로 온 그림을 기기에 먼저 두고,
   분야·이름을 정해 드라이브에 올립니다. 드라이브가 끊겨 있으면 이어지는 순간 올립니다. */
import * as S from './store.js';
import * as D from './drive.js';
import { look, bigOf } from './importer.js';
import { judge } from './ai.js';
import { sha256, day, ageFrom, goodTitle, pinLink, fileName } from './util.js';
const IN = 'in:', HERE = location.origin, mine = k => String(k).startsWith(IN);
const subs = new Set(); export const onDone = f => subs.add(f); const tell = r => subs.forEach(f => f(r));
export const waiting = () => Object.keys(S.kv).filter(mine).length;
const say = m => postMessage({ to: 'pin-ext', ...m }, HERE);
export async function put(x) { await S.setKv(IN + (x.k || Date.now() + '-' + Math.random().toString(36).slice(2, 7)), x); pump(); }
const alive = pin => { if (pin) for (const i of S.items.values()) if (i.pin === pin && !i.del) return i; return null; };
async function one(key, x) {
  const clear = async r => { await S.delKv(key); if (x.link && S.items.get(x.link)?.link) { const l = S.items.get(x.link); l.link = ''; await S.save([l], true); } say({ t: 'done', k: x.k, same: !!r.same, fail: !!r.fail, f: r.it?.f, n: r.it?.n }); tell(r); };
  let it = alive(x.pin); const id = it ? '' : await sha256(await x.blob.arrayBuffer()), old = it || S.items.get(id), a = x.created ? ageFrom(x.created) : '', on = day(Date.now());
  if (old && !old.gone && old.fid) {
    const back = !!old.del; old.del = 0; if (x.pin && !old.pin) old.pin = x.pin; if (x.ai !== undefined && !old.aim) old.ai = x.ai;
    if (x.h && x.h !== old.h) { if (old.h) old.hist = [...(old.hist || [[old.d, old.h]]), [on, x.h]].slice(-24); old.h = x.h; if (a) old.a = a; old.d = on; }
    await S.save([old]); return clear({ it: old, same: !back });
  }
  let l; try { l = await look(x.blob); } catch { return clear({ fail: true }); }
  let ai = null; try { ai = await judge(x.blob); } catch (e) { x.tries = (x.tries || 0) + 1; await S.setKv(key, x); if (x.tries < 3) throw e; }
  it = { id, n: goodTitle(x.title) || ai?.n || '이름 없는 그림', f: ai?.f || '미분류', b: ai ? bigOf(ai.f) || ai.b : '기타', h: x.h || 0, a, d: on, add: Date.now(), pin: x.pin || '', w: l.w, ht: l.ht, c: l.c, s: x.blob.size, fid: '', pk: '', t: old?.t || 0, ...(x.ai !== undefined && { ai: x.ai }) };
  it.fid = await D.uploadImage(x.blob.type ? x.blob : x.blob.slice(0, x.blob.size, 'image/jpeg'), fileName(it), it.b, id);
  await S.putThumbs([[id, l.th]]); S.putFull(id, x.blob); await S.save([it]); await clear({ it });
}
let busy = false, more = false;
/* 창을 두 개 열어도 한 창만 올리도록 잠급니다. */
export async function pump() {
  if (busy) { more = true; return; } if (!D.ready() || !D.last) return; busy = true;
  const work = async () => { for (const key of (await S.kvKeys()).filter(mine)) { const x = await S.getKv(key); if (x) await one(key, x); } const left = new Set(await S.kvKeys()); for (const k of Object.keys(S.kv)) if (mine(k) && !left.has(k)) delete S.kv[k]; };
  let bad = false; try { do { more = false; await (navigator.locks ? navigator.locks.request('pin-inbox', work) : work()); } while (more); } catch (e) { bad = true; console.warn('inbox', e.message); } finally { busy = false; }
  if (bad) setTimeout(pump, 30000);
}
/* 휴대폰 공유: 그림이 오면 바로, 주소만 오면 적어 두었다가 PC 크롬 단추가 그림을 가져옵니다. */
async function shares() {
  if (!self.caches) return; const c = await caches.open('pin-share');
  for (const q of await c.keys()) {
    const r = await c.match(q), text = decodeURIComponent(r.headers.get('x-text') || ''), b = await r.blob(), url = pinLink(text);
    if (b.size) await put({ blob: b.type ? b : new Blob([b], { type: 'image/jpeg' }), pin: /\/pin\/(\d+)/.exec(url)?.[1] || '', title: '' });
    else if (url) { const id = 'link:' + await sha256(new TextEncoder().encode(url)); if (!S.items.get(id)?.link) { await S.save([{ id, link: url, del: 1, gone: 1, n: '', f: '', b: '', h: 0, a: '', d: day(Date.now()), add: 0, w: 1, ht: 1, c: '', t: S.items.get(id)?.t || 0 }]); } setTimeout(() => tell({ link: true }), 400); }
    await c.delete(q);
  }
  if (/[?&]shared/.test(location.search)) history.replaceState(null, '', location.pathname);
}
let sent = '';
function report() {
  const pins = [], links = [], check = []; for (const i of S.items.values()) { if (i.link) links.push({ id: i.id, url: i.link }); else if (i.pin && !i.del) { pins.push(i.pin); if (i.ai === undefined && /^\d+$/.test(i.pin)) check.push([i.h, i.pin]); } }
  check.sort((a, b) => b[0] - a[0]); const sig = pins.length + '|' + pins.at(-1) + '|' + links.map(l => l.id).join(); if (sig === sent) return; sent = sig; say({ t: 'have', pins, links, check: check.map(c => c[1]) });
}
export function start() {
  addEventListener('message', async e => {
    if (e.source !== window || e.origin !== HERE || e.data?.to !== 'pin-app') return; const m = e.data;
    if (m.t === 'hello') { sent = ''; report(); return; }
    if (m.t === 'ai' && m.r && typeof m.r === 'object') {
      const l = []; for (const i of S.items.values()) if (i.pin && Object.hasOwn(m.r, i.pin) && !i.aim && !i.link) { const v = [1, 0, -1].includes(m.r[i.pin]) ? m.r[i.pin] : -1; if (i.ai !== v) { i.ai = v; l.push(i); } }
      try { if (l.length) await S.save(l); say({ t: 'aigot' }); } catch (x) { console.warn('inbox', x.message); } return;
    }
    if (m.t === 'linkdone') { const l = S.items.get(m.id); if (l?.link) { l.link = ''; await S.save([l], true); } return; }
    if (m.t === 'pin' && m.blob instanceof Blob && /^image\//.test(m.blob.type)) { try { await put({ k: String(m.k), blob: m.blob, pin: /^\d+$/.test(m.pin) ? String(m.pin) : '', h: Math.max(0, Math.round(+m.h || 0)), created: m.created || '', title: String(m.title || ''), ai: m.ai === 1 ? 1 : m.ai === 0 ? 0 : undefined, link: S.items.get(m.link)?.link ? m.link : '' }); say({ t: 'got', k: m.k, on: D.ready() }); } catch (x) { console.warn('inbox', x.message); } }
  });
  let t = 0; S.onChange(w => { if (w === 'items' && !t) t = setTimeout(() => { t = 0; report(); }, 800); });
  D.onState(s => { if (s === 'ok') pump(); }); say({ t: 'ready' }); report(); shares().catch(() => {});
  navigator.serviceWorker?.addEventListener('controllerchange', () => shares().catch(() => {}));
}
