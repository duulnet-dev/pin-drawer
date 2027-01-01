/* 새 그림 넣기. 이미 있는 그림은 내용으로 알아보고 건너뜁니다. 하트 숫자가 바뀐 그림은 숫자만 고치고 변화를 남깁니다. */
import * as S from './store.js';
import * as D from './drive.js';
import { judge } from './ai.js';
import { parseName, parseCsv, sha256, histogram, makePack, day, goodTitle } from './util.js';
const IMG = /\.(jpe?g|png|webp|gif|avif|bmp)$/i, THUMB = 440, LANES = 4, PACK = 40;
export async function scanHandle(root) {
  const out = []; let csv = null;
  const walk = async (h, path) => {
    for await (const e of h.values()) {
      if (e.kind === 'directory') { if (!/^[_.]/.test(e.name)) await walk(e, [...path, e.name]); }
      else if (IMG.test(e.name)) out.push({ path, name: e.name, get: () => e.getFile(), dir: h });
      else if (!path.length && e.name.normalize('NFC') === '_목록.csv') csv = await (await e.getFile()).text();
    }
  };
  await walk(root, []); return { files: out, csv, top: root.name };
}
export async function scanList(list) {
  const out = []; let csv = null, top = '';
  for (const f of list) {
    const p = (f.webkitRelativePath || '').split('/').filter(Boolean); p.pop(); if (p.length) top = p.shift();
    if (!p.length && f.name.normalize('NFC') === '_목록.csv') { csv = await f.text(); continue; }
    if (p.some(x => /^[_.]/.test(x)) || !(IMG.test(f.name) || /^image\//.test(f.type))) continue;
    out.push({ path: p, name: f.name, get: async () => f });
  }
  return { files: out, csv, top };
}
export async function look(blob) {
  const bmp = await createImageBitmap(blob), w = bmp.width, ht = bmp.height, k = Math.min(1, THUMB / w, 1100 / ht);
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(ht * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  const s = document.createElement('canvas'); s.width = s.height = 32; const y = s.getContext('2d', { willReadFrequently: true }); y.drawImage(c, 0, 0, 32, 32);
  const as = (t, q) => new Promise(r => c.toBlob(r, t, q)); let th = await as('image/webp', .74); if (!th || th.type !== 'image/webp') th = await as('image/jpeg', .76);
  return { w, ht, c: histogram(y.getImageData(0, 0, 32, 32).data), th };
}
export const job = { on: false, stop: false, done: 0, total: 0, added: 0, updated: 0, same: 0, failed: [], note: '' };
export const bigOf = f => { for (const i of S.items.values()) if (i.f === f && !i.del) return i.b; return ''; };
export async function run({ files, csv, top = '' }, tell) {
  if (job.on) return; D.pace(8000); Object.assign(job, { on: true, stop: false, done: 0, total: files.length, added: 0, updated: 0, same: 0, failed: [], note: '' });
  const pins = new Map(); if (csv) for (const r of parseCsv(csv)) if (r.pin && r.file) pins.set(r.file.normalize('NFC').replace(/\\/g, '/'), r.pin);
  let lockw = null; try { lockw = await navigator.wakeLock?.request('screen'); } catch {}
  const seen = S.kv.seen || {}, busy = new Set(); let bag = [], flushing = Promise.resolve(), fatal = null;
  const flush = () => { const b = bag; bag = []; if (!b.length) return flushing; return flushing = flushing.then(async () => { const pk = await D.uploadPack(await makePack(b.map(x => [x.it.id, x.th]))); b.forEach(x => { x.it.pk = pk; }); await S.save(b.map(x => x.it)); }); };
  try {
    const have = new Map((await D.listImages()).map(f => [f.sha256Checksum, f.id]));
    const one = async f => {
      const file = await f.get(), path = f.path.map(x => x.normalize('NFC')), key = [...path, f.name].join('/') + '|' + file.size + '|' + file.lastModified;
      const p = parseName(f.name), on = day(file.lastModified || Date.now());
      let id = seen[key], buf; if (!id || !S.items.has(id)) { buf = await file.arrayBuffer(); id = await sha256(buf); }
      if (busy.has(id)) { job.same++; return; } busy.add(id);
      const old = S.items.get(id);
      if (old && (old.del || old.fid)) {
        seen[key] = id; let up = false;
        if (!old.del && p.h && p.h !== old.h && on > (old.d || '')) { old.hist = [...(old.hist || [[old.d, old.h]]), [on, p.h]].slice(-24); old.h = p.h; old.a = p.a; old.d = on; up = true; }
        const pin = pins.get([...path, f.name.normalize('NFC')].join('/')); if (pin && !old.pin) { old.pin = pin; up = true; }
        if (up) { await S.save([old], true); job.updated++; } else job.same++; return;
      }
      const l = await look(file), ai = !p.f && !path.length ? await judge(file).catch(() => null) : null;
      if (ai) p.n = goodTitle(p.n) || ai.n;
      const field = p.f || path.at(-1) || ai?.f || '미분류', big = ai ? bigOf(ai.f) || ai.b : p.f ? path[0] || bigOf(field) || (top && !/^[_.]/.test(top) ? top : '기타') : path.length ? '내 수집' : '기타';
      const fid = have.get(id) || await D.uploadImage(file.type ? file : file.slice(0, file.size, 'image/jpeg'), f.name.normalize('NFC'), big, id);
      const it = { id, n: p.n, f: field, b: big, h: p.h, a: p.a, d: on, add: Date.now(), pin: pins.get([...path, f.name.normalize('NFC')].join('/')) || '', w: l.w, ht: l.ht, c: l.c, s: file.size, fid, pk: '' };
      await S.putThumbs([[id, l.th]]); await S.save([it], true); seen[key] = id; job.added++; bag.push({ it, th: l.th }); if (bag.length >= PACK) flush().catch(e => { fatal = e; });
    };
    let i = 0;
    await Promise.all(Array.from({ length: LANES }, async () => {
      while (i < files.length && !job.stop && !fatal) {
        const f = files[i++];
        try { await one(f); } catch (e) { if (e.login || e.quota || e.offline) fatal = e; else job.failed.push([f.name, e.message || '읽을 수 없는 그림']); }
        job.done++; tell();
      }
    }));
    await flush();
  } catch (e) { fatal = fatal || e; }
  await S.setKv('seen', seen); try { lockw?.release(); } catch {}
  job.note = fatal ? (fatal.login ? '구글 연결이 끊겨 멈췄습니다. 화면을 한 번 누른 뒤 다시 시작하면 남은 것만 이어서 올립니다.' : fatal.message + ' 다시 시작하면 남은 것만 이어서 올립니다.') : job.stop ? '멈췄습니다. 다시 시작하면 남은 것만 이어서 올립니다.' : '';
  if (job.added || job.updated) await S.setKv('log', [{ t: Date.now(), add: job.added, up: job.updated }, ...(S.kv.log || [])].slice(0, 60));
  job.on = false; D.pace(1000); S.emit('items'); D.sync().catch(() => {}); tell();
}
/* 앞서 묶음을 올리기 전에 멈춘 그림들의 미리보기를 마저 올립니다. */
export async function healPacks() {
  if (job.on || !D.ready()) return; const l = [...S.items.values()].filter(i => !i.pk && !i.del && i.fid).slice(0, 120), bag = [];
  for (const it of l) { let th = await S.getThumb(it.id); if (!th) { try { th = (await look(await D.download(it.fid))).th; await S.putThumbs([[it.id, th]]); } catch { continue; } } bag.push([it, th]); }
  if (!bag.length || job.on) return; const pk = await D.uploadPack(await makePack(bag.map(([i, t]) => [i.id, t]))); bag.forEach(([i]) => { i.pk = pk; }); await S.save(bag.map(b => b[0]));
}
/* PC 공간 비우기: 드라이브에 똑같은 파일이 있는 것이 확인된 그림만 고릅니다. */
export async function verify({ files }, tell) {
  const have = new Set((await D.listImages()).map(f => f.sha256Checksum)), ok = [], no = []; let size = 0, n = 0;
  for (const f of files) { const file = await f.get(), id = await sha256(await file.arrayBuffer()); if (have.has(id) && S.items.get(id)?.fid) { ok.push(f); size += file.size; } else no.push(f); tell(++n, files.length); }
  return { ok, no, size };
}
