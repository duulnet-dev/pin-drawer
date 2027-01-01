/* 파일명 읽기, 색 뽑기 같은 작은 계산들 */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmt = n => Number(n || 0).toLocaleString('ko-KR');
export const day = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const UNIT = { m: 1 / 1440, h: 1 / 24, d: 1, D: 1, w: 7, W: 7, H: 1 / 24, M: 30.4, Y: 365, y: 365 }, UNAME = { m: '분', h: '시간', d: '일', D: '일', w: '주', W: '주', H: '시간', M: '개월', Y: '년', y: '년' };
const ageOf = a => /^(\d+)([mhHdDwWMYy])$/.exec(a || '');
export const ageDays = a => { const m = ageOf(a); return m ? Math.max(1, m[1] * UNIT[m[2]]) : 0; };
export const ageText = a => { const m = ageOf(a); return m ? m[1] + UNAME[m[2]] : ''; };
export const perDay = it => { const d = ageDays(it.a); return d ? it.h / d : 0; };
/* 분야-하트(6자리)-기간-이름.jpg */
export function parseName(file) {
  const base = file.normalize('NFC').replace(/\.[^.]+$/, '');
  const m = /^(.+?)-(\d{5,8})-(\d+[mhHdDwWMYy])-(.+)$/.exec(base);
  return m ? { f: m[1].trim(), h: +m[2], a: m[3], n: m[4].trim() } : { f: '', h: 0, a: '', n: base };
}
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false; text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() || []; return rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
}
/* 색 12칸. 그림마다 각 칸이 차지하는 비율을 0~35의 글자 하나로 적습니다. */
export const COLORS = [['red', '빨강', '#d8343a'], ['orange', '주황', '#ee8434'], ['yellow', '노랑', '#f2cb3c'], ['green', '초록', '#4b9a57'], ['teal', '청록', '#2f9c9c'], ['blue', '파랑', '#3569c9'], ['purple', '보라', '#8455b8'], ['pink', '분홍', '#ee8fb4'], ['brown', '갈색', '#875a3b'], ['black', '검정', '#1c1c1c'], ['gray', '회색', '#969696'], ['white', '하양', '#f6f4ef']];
export function colorBin(r, g, b) {
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, d = mx - mn, s = mx ? d / mx : 0;
  if (mx < .17) return 9;
  if (s < .13) return mx > .82 ? 11 : mx < .27 ? 9 : 10;
  r /= 255; g /= 255; b /= 255;
  let h = (mx === r ? (g - b) / d : mx === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60; if (h < 0) h += 360;
  if (mx > .86 && s < .2) return h > 300 || h < 20 ? 7 : 11;
  if ((h >= 14 && h < 48) && mx < .62) return 8;
  if (h < 14 || h >= 345) return mx > .8 && s < .5 ? 7 : 0;
  if (h < 42) return s < .32 ? 8 : 1; if (h < 68) return 2; if (h < 160) return 3; if (h < 195) return 4; if (h < 255) return 5; if (h < 295) return 6; return 7;
}
export function histogram(px) {
  const c = Array(12).fill(0); let n = 0;
  for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 128) continue; c[colorBin(px[i], px[i + 1], px[i + 2])]++; n++; }
  return c.map(x => Math.min(35, Math.round(x / (n || 1) * 35)).toString(36)).join('');
}
export const bins = c => Array.from(c || '000000000000', x => parseInt(x, 36) / 35);
export const hasColor = (it, i) => bins(it.c)[i] >= (i > 8 ? .34 : .17);
export function similar(it, all, n = 18) {
  const a = bins(it.c), ar = it.w / it.ht;
  return all.filter(x => x.id !== it.id && !x.del).map(x => {
    const b = bins(x.c); let d = 0; for (let i = 0; i < 12; i++) d += Math.abs(a[i] - b[i]);
    return [d + (x.f === it.f ? 0 : x.b === it.b ? .45 : .8) + Math.abs(Math.log(ar / (x.w / x.ht))) * .3, x];
  }).sort((p, q) => p[0] - q[0]).slice(0, n).map(p => p[1]);
}
export const shape = it => { const r = it.w / it.ht; return r > 1.15 ? 'wide' : r < .87 ? 'tall' : 'square'; };
export const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async buf => hex(await crypto.subtle.digest('SHA-256', buf));
/* 미리보기 묶음: [머리 길이 4바이트][{그림번호:[시작,길이]}][그림들] */
export async function makePack(entries) {
  let off = 0; const idx = {}; for (const [id, b] of entries) { idx[id] = [off, b.size]; off += b.size; }
  const head = new TextEncoder().encode(JSON.stringify(idx)), len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, head.length);
  return new Blob([len, head, ...entries.map(e => e[1])], { type: 'application/octet-stream' });
}
export function readPack(buf) {
  const n = new DataView(buf).getUint32(0), idx = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  return Object.entries(idx).map(([id, [o, l]]) => [id, new Blob([new Uint8Array(buf, 4 + n + o, l)], { type: 'image/webp' })]);
}
/* 같은 그림이 두 기기에서 바뀌면 나중에 바꾼 쪽이 남습니다. 바뀐 것이 있으면 [로컬이 바뀜, 원격이 낡음]을 알려 줍니다. */
export function merge(local, remote) {
  let changed = false, stale = false; const seen = new Set();
  for (const r of remote) { seen.add(r.id); const l = local.get(r.id); if (!l || (r.t || 0) > (l.t || 0)) { local.set(r.id, r); changed = true; } else if ((l.t || 0) > (r.t || 0)) stale = true; }
  for (const id of local.keys()) if (!seen.has(id)) stale = true;
  return { changed, stale };
}
/* 내려받을 때와 드라이브에 둘 때 쓰는 파일명 */
export const fileName = i => (i.h ? `${i.f}-${String(i.h).padStart(6, '0')}-${i.a}-${i.n}` : `${i.f}-${i.n}`).replace(/[\\/:*?"<>|]/g, ' ') + '.jpg';
/* 올라온 날에서 지금까지를 5D, 3M, 2Y처럼 */
export function ageFrom(created, now = Date.now()) { const d = Math.floor((now - new Date(created)) / 864e5); if (!(d >= 0)) return ''; return d < 31 ? Math.max(1, d) + 'D' : d < 365 ? Math.min(11, Math.round(d / 30.4)) + 'M' : Math.floor(d / 365) + 'Y'; }
/* 핀 제목이 짧은 우리말이면 그대로 이름으로 씁니다. */
export const goodTitle = t => { t = String(t || '').normalize('NFC').replace(/#\S+/g, '').replace(/\s+/g, ' ').trim(); return /[가-힣]/.test(t) && t.length >= 2 && t.length <= 20 ? t : ''; };
export const pinLink = t => /https?:\/\/(?:pin\.it|(?:[\w-]+\.)?pinterest\.[a-z.]{2,6})\/[^\s"'<>]+/i.exec(String(t || ''))?.[0] || '';
/* 인기 단추: 조사한 날의 하트와 그때까지의 기간으로 가립니다. 기간을 모르는 그림은 빠집니다. */
export const isHit = (it, k) => { const d = ageDays(it.a); return !!d && (k === 'o10' ? d >= 365 && it.h >= 1e5 : d < 365 && it.h >= (k === 'y3' ? 3e4 : 1e4)); };
