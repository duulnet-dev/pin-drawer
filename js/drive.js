/* 구글드라이브. 권한은 drive.file 하나라서 앱이 만든 파일만 보고 고칩니다.
   내 드라이브/핀 서랍/<큰 분야>/그림, 내 드라이브/핀 서랍/_앱자료/목록과 미리보기 묶음 */
import * as S from './store.js';
import { readPack } from './util.js';
const CLIENT = '479052168598-ma64d5d88lfq4rcjdci3j5pi0gajigp5.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.file', API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3', DIR = 'application/vnd.google-apps.folder';
const TOK = 'pin-drawer:tok', ROOT = '핀 서랍', DATA = '_앱자료', POLL = 15000;
let token = null, dirty = false, running = null, again = false, timer = 0, remoteMd5 = '', dirs = {};
try { const t = JSON.parse(sessionStorage.getItem(TOK)); if (t?.exp > Date.now() + 60000) token = t; } catch {}
export let state = 'off', last = 0; const subs = new Set(); export const onState = f => subs.add(f); const set = s => { state = s; subs.forEach(f => f(s)); };
export const linked = () => !!S.kv.linked, ready = () => !!token && token.exp > Date.now() + 30000;
const err = (m, x) => Object.assign(new Error(m), x);
const wait = ms => new Promise(r => setTimeout(r, ms));

let gis; export const loadGis = () => window.google?.accounts?.oauth2 ? Promise.resolve() : gis ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => { gis = null; s.remove(); no(err('인터넷 연결을 확인해 주세요.')); }; document.head.append(s); });
export async function login(prompt = '') {
  if (!window.google?.accounts?.oauth2) await loadGis();
  await new Promise((ok, no) => google.accounts.oauth2.initTokenClient({
    client_id: CLIENT, scope: SCOPE,
    callback: r => {
      if (r.error) return no(err('구글 연결이 취소되었습니다.'));
      if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return no(err('구글 창에서 드라이브 권한에 체크해 주세요.'));
      token = { v: r.access_token, exp: Date.now() + Number(r.expires_in || 3600) * 1000 }; try { sessionStorage.setItem(TOK, JSON.stringify(token)); } catch {} ok();
    },
    error_callback: e => no(err(e?.type === 'popup_failed_to_open' ? '구글 창이 막혔습니다. 팝업을 허용해 주세요.' : '구글 창이 닫혔습니다.')),
  }).requestAccessToken({ prompt }));
}
/* 구글 연결은 한 시간쯤 뒤 끊깁니다. 화면을 누르는 순간 조용히 다시 잇습니다. */
let silentAt = 0;
export function silent() { if (!linked() || ready() || !navigator.onLine || !window.google?.accounts?.oauth2 || Date.now() - silentAt < 45000) return; silentAt = Date.now(); login('').then(() => sync()).catch(() => set('login')); }

async function api(url, opt = {}, tries = 0) {
  if (!ready()) throw err('login', { login: true });
  let r; try { r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + token.v, ...opt.headers } }); }
  catch (e) { if (tries < 3 && navigator.onLine) { await wait(800 * 2 ** tries); return api(url, opt, tries + 1); } throw err('인터넷 연결이 끊겼습니다.', { offline: true }); }
  if (r.status === 401) { token = null; sessionStorage.removeItem(TOK); throw err('login', { login: true }); }
  if (r.ok) return r;
  const body = await r.text();
  if (/storageQuotaExceeded/.test(body)) throw err('구글드라이브 공간이 가득 찼습니다.', { quota: true });
  if ((r.status === 429 || r.status >= 500 || /rateLimitExceeded/i.test(body)) && tries < 5) { await wait(1000 * 2 ** tries + Math.random() * 500); return api(url, opt, tries + 1); }
  throw err('드라이브 오류 ' + r.status, { status: r.status });
}
const J = { 'Content-Type': 'application/json' };
export async function list(q, fields) {
  let page = '', out = [];
  do { const j = await (await api(`${API}/files?spaces=drive&pageSize=1000&orderBy=createdTime&fields=nextPageToken,files(${fields})&q=${encodeURIComponent(q + ' and trashed=false')}${page ? '&pageToken=' + encodeURIComponent(page) : ''}`)).json(); out = out.concat(j.files || []); page = j.nextPageToken || ''; } while (page);
  return out;
}
const Q = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
async function dir(name, parent) {
  const key = (parent || '') + '/' + name; if (dirs[key]) return dirs[key];
  return dirs[key] = (async () => {
    const f = await list(`name='${Q(name)}' and mimeType='${DIR}'${parent ? ` and '${parent}' in parents` : " and appProperties has {key='app' and value='pin-drawer'}"}`, 'id');
    if (f[0]) return f[0].id;
    return (await (await api(API + '/files?fields=id', { method: 'POST', headers: J, body: JSON.stringify({ name, mimeType: DIR, appProperties: { app: 'pin-drawer' }, ...(parent && { parents: [parent] }) }) })).json()).id;
  })().catch(e => { delete dirs[key]; throw e; });
}
export const root = () => dir(ROOT); const dataDir = async () => dir(DATA, await root());
async function create(meta, blob, fields = 'id') {
  const b = 'pd' + Math.random().toString(36).slice(2);
  const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`, blob, `\r\n--${b}--`]);
  return (await api(`${UP}/files?uploadType=multipart&fields=${fields}`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body })).json();
}
export const uploadImage = async (blob, name, big, sha) => create({ name, parents: [await dir(big, await root())], appProperties: { app: 'pin-drawer', kind: 'image' } }, blob, 'id,sha256Checksum').then(f => { if (f.sha256Checksum && f.sha256Checksum !== sha) throw err('올린 파일이 원본과 다릅니다.'); return f.id; });
export const uploadPack = async blob => (await create({ name: `미리보기-${Date.now()}.bin`, parents: [await dataDir()], appProperties: { app: 'pin-drawer', kind: 'pack' } }, blob)).id;
export const listImages = () => list("appProperties has {key='kind' and value='image'} and appProperties has {key='app' and value='pin-drawer'}", 'id,sha256Checksum,size');
export const download = async id => (await api(`${API}/files/${encodeURIComponent(id)}?alt=media`)).blob();
export const trash = async id => { try { await api(`${API}/files/${encodeURIComponent(id)}?fields=id`, { method: 'PATCH', headers: J, body: '{"trashed":true}' }); } catch (e) { if (e.status !== 404) throw e; } };
export const quota = async () => (await (await api(API + '/about?fields=storageQuota,user(emailAddress)')).json());
export async function moveFile(id, big, name) {
  const to = await dir(big, await root()), f = await (await api(`${API}/files/${encodeURIComponent(id)}?fields=parents`)).json();
  await api(`${API}/files/${encodeURIComponent(id)}?fields=id&addParents=${to}&removeParents=${(f.parents || []).filter(p => p !== to).join(',')}`, { method: 'PATCH', headers: J, body: JSON.stringify({ name }) });
}
/* 미리보기 묶음은 한 번만 받아 기기에 둡니다. */
const packs = new Map();
export function loadPack(id) { if (!packs.has(id)) packs.set(id, (async () => { const l = readPack(await (await download(id)).arrayBuffer()); await S.putThumbs(l); return new Map(l); })().catch(e => { packs.delete(id); throw e; }).then(m => { setTimeout(() => packs.delete(id), 30000); return m; })); return packs.get(id); }

let dataId = null;
async function findData() {
  if (dataId) return dataId;
  const f = await list(`name='목록.json' and '${await dataDir()}' in parents`, 'id'); if (f[0]) return dataId = f[0].id;
  return null;
}
const doc = () => new Blob([JSON.stringify({ app: 'pin-drawer', v: 1, savedAt: new Date().toISOString(), pin: S.kv.pin || null, log: S.kv.log || [], items: [...S.items.values()] })], { type: 'application/json' });
async function cycle() {
  const id = await findData();
  if (!id) { const f = await create({ name: '목록.json', parents: [await dataDir()], description: '핀 서랍 앱의 목록입니다. 지우거나 고치지 마세요.', appProperties: { app: 'pin-drawer' } }, doc(), 'id,md5Checksum'); dataId = f.id; remoteMd5 = f.md5Checksum; dirty = false; return; }
  const m = await (await api(`${API}/files/${id}?fields=md5Checksum,trashed`)).json(); if (m.trashed) { dataId = null; dirs = {}; return cycle(); }
  if (m.md5Checksum !== remoteMd5) {
    const x = JSON.parse(await (await download(id)).text());
    if (x.app !== 'pin-drawer' || !Array.isArray(x.items)) throw err('드라이브의 목록 파일을 읽지 못했습니다.');
    const r = await S.absorb(x.items); if (r.stale) dirty = true;
    if (x.pin && (x.pin.t || 0) > (S.kv.pin?.t || 0)) { await S.setKv('pin', x.pin); S.emit('pin'); } else if ((S.kv.pin?.t || 0) > (x.pin?.t || 0)) dirty = true;
    const log = [...new Map([...(x.log || []), ...(S.kv.log || [])].map(l => [l.t, l])).values()].sort((a, b) => b.t - a.t).slice(0, 60);
    if (log.length !== (x.log || []).length) dirty = true; await S.setKv('log', log); remoteMd5 = m.md5Checksum;
  }
  if (dirty) { dirty = false; try { const f = await (await api(`${UP}/files/${id}?uploadType=media&fields=md5Checksum`, { method: 'PATCH', headers: J, body: doc() })).json(); remoteMd5 = f.md5Checksum; } catch (e) { dirty = true; throw e; } }
}
export function sync() {
  if (!linked()) return Promise.resolve(); if (!navigator.onLine) { set('offline'); return Promise.resolve(); } if (!ready()) { set('login'); return Promise.resolve(); }
  if (running) { again = true; return running; }
  return running = (async () => {
    set(state === 'ok' && !dirty ? 'ok' : 'busy');
    try { do { again = false; await cycle(); } while (again); last = Date.now(); set('ok'); }
    catch (e) { if (e.status === 404) { dataId = null; dirs = {}; } console.warn('sync', e.message); set(e.login ? 'login' : e.offline ? 'offline' : 'error'); throw e; }
  })().finally(() => { running = null; });
}
let gap = 1000; export const pace = ms => { gap = ms; };
const quiet = () => sync().catch(() => {});
export const touch = () => { dirty = true; S.setKv('dirty', true); quiet(); };
export async function connect(prompt = 'select_account') { await login(prompt); await S.setKv('linked', true); remoteMd5 = ''; await sync(); }
export async function disconnect() { if (dirty && ready()) await sync(); token = null; sessionStorage.removeItem(TOK); await S.setKv('linked', false); set('off'); }
export function start() {
  S.setDirty(() => { dirty = true; S.setKv('dirty', true); timer ||= setTimeout(() => { timer = 0; quiet(); }, gap); }); dirty = !!S.kv.dirty;
  onState(s => { if (s === 'ok' && !dirty && S.kv.dirty) S.setKv('dirty', false); });
  loadGis().catch(() => {});
  setInterval(() => { if (document.visibilityState === 'visible' && ready()) quiet(); }, POLL);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' || dirty) quiet(); });
  addEventListener('online', quiet); addEventListener('offline', () => set('offline'));
  if (linked()) quiet();
}
