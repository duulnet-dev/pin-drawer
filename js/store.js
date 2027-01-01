/* 기기 저장소. 목록·미리보기·최근에 본 원본을 이 기기에 먼저 둡니다. */
import { merge } from './util.js';
let db; const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const st = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);
export const items = new Map(); export let kv = {};
const subs = new Set(); export const onChange = f => subs.add(f); export const emit = why => subs.forEach(f => f(why));
let markDirty = () => {}; export const setDirty = f => { markDirty = f; };
export async function open() {
  const r = indexedDB.open('pin-drawer', 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('items', { keyPath: 'id' }); d.createObjectStore('thumbs'); d.createObjectStore('full'); d.createObjectStore('kv'); };
  db = await wrap(r); db.onversionchange = () => db.close();
  for (const it of await wrap(st('items').getAll())) items.set(it.id, it);
  const s = st('kv'), [k, v] = await Promise.all([wrap(s.getAllKeys()), wrap(s.getAll())]); k.forEach((x, i) => { kv[x] = v[i]; });
  navigator.storage?.persist?.().catch(() => {});
}
export const setKv = (k, v) => { kv[k] = v; return wrap(st('kv', 'readwrite').put(v, k)); };
export const delKv = k => { delete kv[k]; return wrap(st('kv', 'readwrite').delete(k)); };
export const kvKeys = () => wrap(st('kv').getAllKeys());
export const getKv = k => wrap(st('kv').get(k));
const write = list => new Promise((ok, no) => { const t = db.transaction('items', 'readwrite'), s = t.objectStore('items'); list.forEach(i => s.put(i)); t.oncomplete = ok; t.onerror = () => no(t.error); });
export async function save(list, quiet) { const t = Date.now(); list.forEach(i => { i.t = Math.max(t, (i.t || 0) + 1); items.set(i.id, i); }); await write(list); markDirty(); if (!quiet) emit('items'); }
export async function absorb(remote) { const before = new Map(items), r = merge(items, remote); if (r.changed) { await write([...items.values()].filter(i => before.get(i.id) !== i)); emit('items'); } return r; }
export const getThumb = id => wrap(st('thumbs').get(id));
export const putThumbs = list => new Promise((ok, no) => { const t = db.transaction('thumbs', 'readwrite'), s = t.objectStore('thumbs'); list.forEach(([id, b]) => s.put(b, id)); t.oncomplete = ok; t.onerror = () => no(t.error); });
export const thumbKeys = () => wrap(st('thumbs').getAllKeys());
export const getFull = async id => (await wrap(st('full').get(id)))?.b;
const KEEP = 250;
export async function putFull(id, b) {
  try {
    await wrap(st('full', 'readwrite').put({ b, at: Date.now() }, id)); const keys = await wrap(st('full').getAllKeys());
    if (keys.length > KEEP) { const all = await wrap(st('full').getAll()); const old = keys.map((k, i) => [k, all[i].at]).sort((a, c) => a[1] - c[1]).slice(0, keys.length - KEEP + 30); const s = st('full', 'readwrite'); old.forEach(o => s.delete(o[0])); }
  } catch {}
}
export const delLocal = async list => { const t = db.transaction(['items', 'thumbs', 'full'], 'readwrite'); list.forEach(id => { t.objectStore('thumbs').delete(id); t.objectStore('full').delete(id); }); };
export const wipe = () => { db.close(); return wrap(indexedDB.deleteDatabase('pin-drawer')); };
