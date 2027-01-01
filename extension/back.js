/* 그림을 받아 이 브라우저에 먼저 적어 두고, 핀 서랍 창이 열려 있으면 바로 넘깁니다. 핀 서랍이 받았다고 알려 준 것만 지웁니다. */
import { readPin, pinId } from './pin.js';
const APP = 'https://duulnet-dev.github.io/pin-drawer/*';
const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let db; const store = async mode => { db ||= new Promise((ok, no) => { const r = indexedDB.open('pin-queue', 1); r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); }; }); return (await db).transaction('q', mode).objectStore('q'); };
const all = async () => wrap((await store('readonly')).getAll()), save = async x => wrap((await store('readwrite')).put(x)), drop = async k => wrap((await store('readwrite')).delete(k));
const have = async () => (await chrome.storage.local.get('pins')).pins || [];
const b64 = async b => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
async function page(url, credentials = 'include') { const r = await fetch(url, { credentials }); if (!r.ok) throw new Error('핀 페이지를 읽지 못했습니다.'); return { id: pinId(r.url) || pinId(url), html: await r.text() }; }
async function info(id) { const p = readPin((await page(`https://www.pinterest.com/pin/${id}/`)).html, id); if (!p) throw new Error('핀 정보를 읽지 못했습니다.'); return p; }
async function image(urls) { for (const u of urls.filter(u => /^https:\/\/i\.pinimg\.com\//.test(u))) { try { const r = await fetch(u); if (!r.ok) continue; const b = await r.blob(); if (/^image\//.test(b.type) && b.size > 1000) return b; } catch {} } throw new Error('그림을 받지 못했습니다.'); }
/* 핀 서랍 창에 넘기기. 받은 창이 없으면 그대로 기다립니다. */
async function give(list) {
  const tabs = await chrome.tabs.query({ url: APP }); let on = false;
  for (const x of list || await all()) { const m = { t: 'pin', k: x.k, pin: x.pin, h: x.h, created: x.created, title: x.title, ai: x.ai, link: x.link || '', type: x.blob.type, data: await b64(x.blob) };
    for (const t of tabs) { try { const r = await chrome.tabs.sendMessage(t.id, m); if (r?.ok) { await drop(x.k); on ||= r.on; break; } } catch {} } }
  return on;
}
const doing = new Map();
function add(p, tab, link) {
  if (!doing.has(p.pin)) doing.set(p.pin, (async () => {
    if ((await have()).includes(p.pin)) return { same: true };
    const wait = (await all()).find(x => x.pin === p.pin), x = wait || { k: `${Date.now()}-${p.pin}`, pin: p.pin, h: p.h, created: p.created, title: p.title, ai: p.ai, link: link || '', blob: await image(p.urls) };
    if (!wait) await save(x); if (tab) await chrome.storage.session.set({ ['tab:' + x.k]: tab }); return { ok: true, up: await give([x]) };
  })().finally(() => doing.delete(p.pin)));
  return doing.get(p.pin);
}
let linking = false;
async function links(list) { if (linking) return; linking = true; try { for (const l of list.slice(0, 20)) { try { const g = await page(l.url); if (!g.id) continue; const p = readPin(g.html, g.id) || await info(g.id); const r = await add(p, 0, l.id); if (r.same) await toApp({ t: 'linkdone', id: l.id }); } catch {} await new Promise(r => setTimeout(r, 4000)); } } finally { linking = false; } }
const toApp = async m => { for (const t of await chrome.tabs.query({ url: APP })) { try { await chrome.tabs.sendMessage(t.id, m); return; } catch {} } };
const act = {
  add: async (m, s) => add(m.p || await info(m.id), s.tab?.id), have: async m => ({ has: (await have()).includes(m.id) || (await all()).some(x => x.pin === m.id) }),
  app: async () => { await give(); await hand(); },
  pins: async m => { await chrome.storage.local.set({ pins: m.pins }); await plan(m.check || []); if (m.links?.length) links(m.links); },
  done: async m => { const key = 'tab:' + m.k, t = (await chrome.storage.session.get(key))[key]; if (!t) return; await chrome.storage.session.remove(key); chrome.tabs.sendMessage(t, { t: 'done', same: m.same, fail: m.fail, f: m.f, n: m.n }).catch(() => {}); },
};
/* ── 이미 있는 그림의 AI 표시 확인 ──
   핀 서랍이 알려 준 핀을 하나씩 천천히 열어 봅니다. 로그인하지 않은 상태로 먼저 물어 계정에 부담을 주지 않습니다.
   여러 번 이어서 못 읽으면 방금 읽힌 핀을 다시 열어 보고, 그것도 안 되면 몇 시간 쉬었다가 남은 것부터 이어서 합니다. 크롬이 켜져 있는 동안만 돕니다. */
const GAP = 4000, REST = 4 * 3600e3, sleep = ms => new Promise(r => setTimeout(r, ms)), get = async k => (await chrome.storage.local.get(k))[k];
/* 적어 둔 것을 읽고 고치는 일은 한 번에 하나씩만 합니다. */
let line = Promise.resolve(); const alone = f => { const r = line.then(f); line = r.catch(() => {}); return r; };
async function plan(list) { await alone(async () => { const done = await get('ais') || {}; await chrome.storage.local.set({ todo: list.filter(p => !(p in done)) }); }); if (list.length) { await chrome.alarms.create('walk', { periodInMinutes: 1 }); walk(); } }
/* 확인한 것을 핀 서랍에 넘기고, 받았다는 것만 지웁니다. */
async function hand() {
  const r = await get('ais') || {}, part = Object.fromEntries(Object.entries(r).slice(0, 400)); if (!Object.keys(part).length) return;
  for (const t of await chrome.tabs.query({ url: APP })) { try { if ((await chrome.tabs.sendMessage(t.id, { t: 'ai', r: part, left: (await get('todo') || []).length }))?.ok) { await alone(async () => { const now = await get('ais') || {}; for (const k in part) delete now[k]; await chrome.storage.local.set({ ais: now }); }); return; } } catch {} }
}
let how = 'omit', noAnon = 0, walking = false;
async function look(id) {
  if (how === 'omit') { const p = await page(`https://www.pinterest.com/pin/${id}/`, 'omit').then(g => readPin(g.html, id), () => null); if (p) { noAnon = 0; return p; } await sleep(1500); }
  const p = await page(`https://www.pinterest.com/pin/${id}/`).then(g => readPin(g.html, id), () => null); if (p && how === 'omit' && ++noAnon >= 3) how = 'include'; return p;
}
async function walk() {
  if (walking) return; walking = true; let blank = [], n = 0, good = ''; const gap = await get('gap') || GAP;
  try {
    while (true) {
      const todo = await get('todo') || []; if (Date.now() < (await get('restUntil') || 0)) break;
      const id = todo.find(x => !blank.includes(x)); if (!id) { if (blank.length) await note(blank, -1); blank = []; await chrome.alarms.clear('walk'); break; }
      if (!navigator.onLine) break; if (!n) chrome.power.requestKeepAwake('system');
      const p = await look(id);
      if (p) { if (blank.length) { await note(blank, -1); blank = []; } await note([id], p.ai); good = id; } else { blank.push(id); if (blank.length >= 8) { if (good && await look(good)) { await note(blank, -1); blank = []; continue; } await chrome.storage.local.set({ restUntil: Date.now() + REST }); break; } }
      if (++n % 50 === 0 || n === 5) await hand(); await sleep(gap * (.7 + Math.random() * .6));
    }
  } catch (e) { console.warn('walk', e); } finally { walking = false; chrome.power.releaseKeepAwake(); await hand().catch(() => {}); }
}
const note = (ids, v) => alone(async () => { const { ais = {}, todo = [] } = await chrome.storage.local.get(['ais', 'todo']); ids.forEach(i => { ais[i] = v; }); await chrome.storage.local.set({ ais, todo: todo.filter(x => !ids.includes(x)) }); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'walk') walk(); }); chrome.runtime.onStartup.addListener(() => walk());
chrome.runtime.onMessage.addListener((m, s, reply) => { if (s.id !== chrome.runtime.id || !Object.hasOwn(act, m?.t)) return; Promise.resolve(act[m.t](m, s)).then(r => reply(r || {}), e => reply({ err: String(e?.message || e) })); return true; });
