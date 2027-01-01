import * as S from './store.js';
import * as D from './drive.js';
import * as I from './importer.js';
import * as L from './lock.js';
import * as N from './inbox.js';
import { esc, fmt, day, ageText, ageDays, perDay, COLORS, hasColor, similar, shape, fileName, isHit } from './util.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IC = {
  all: svg('<rect x="4" y="4" width="7" height="9"/><rect x="13" y="4" width="7" height="5"/><rect x="4" y="15" width="7" height="5"/><rect x="13" y="11" width="7" height="9"/>'),
  heart: svg('<path d="M12 20S4 15 4 9.2a4.2 4.2 0 0 1 8-1.9 4.2 4.2 0 0 1 8 1.9C20 15 12 20 12 20Z"/>'),
  drawer: svg('<rect x="4" y="4" width="16" height="16"/><path d="M4 12h16M10 8h4M10 16h4"/>'), add: svg('<path d="M12 5v14M5 12h14"/>'), more: svg('<path d="M5 7h14M5 12h14M5 17h14"/>'),
  new: svg('<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>'), trash: svg('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>'), stat: svg('<path d="M5 20V11M12 20V4M19 20v-6"/>'), gear: svg('<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>'),
  close: svg('<path d="m6 6 12 12M18 6 6 18"/>'), left: svg('<path d="m15 5-7 7 7 7"/>'), right: svg('<path d="m9 5 7 7-7 7"/>'), back: svg('<path d="M9 4 4 12l5 8M5 12h15"/>'),
};
const ui = Object.assign({ sort: 'day', col: 210, idle: 5, theme: '' }, (() => { try { return JSON.parse(localStorage.getItem('pin-drawer:ui')) || {}; } catch { return {}; } })());
const keep = () => localStorage.setItem('pin-drawer:ui', JSON.stringify(ui));
const v = { page: 'grid', kind: 'all', b: '', f: '', q: '', color: -1, shape: '', age: 0, min: 0, tag: '', hit: '', ai: '', seed: 1, open: '' };
const SORTS = [['day', '하루 하트 많은 순'], ['heart', '하트 많은 순'], ['add', '최근에 넣은 순'], ['fresh', '올라온 지 얼마 안 된 순'], ['rise', '하트가 많이 오른 순'], ['name', '이름 순'], ['mix', '섞어 보기']];
const live = () => [...S.items.values()].filter(i => !i.del);
let shown = [], sel = null, unlocked = false, toastT;
function toast(m, act, fn) { const t = $('#toast'); t.innerHTML = esc(m) + (act ? `<button>${esc(act)}</button>` : ''); t.classList.add('on'); if (act) $('button', t).onclick = () => { t.classList.remove('on'); fn(); }; clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), act ? 7000 : 3200); }
const theme = () => { if (ui.theme) document.documentElement.dataset.theme = ui.theme; else delete document.documentElement.dataset.theme; };

/* ───── 잠금 화면 ───── */
let code = '', first = '', gate = '';
function showGate(mode, msg = '') {
  gate = mode; code = ''; if (mode !== 'again') first = ''; unlocked = false; $('#view').close(); $('#box').close(); $('#app').hidden = true; const g = $('#gate'); g.hidden = false;
  if (mode === 'connect') {
    g.innerHTML = `<div class="gatebox"><img src="icons/icon-192.png" alt="" width="72" height="72"><h1>핀 서랍</h1><p>그림은 내 구글드라이브에 보관하고, 이 기기에는 작은 미리보기만 둡니다. 먼저 구글드라이브를 연결해 주세요.</p><button class="btn main" id="gConnect">구글드라이브 연결</button><p class="err" role="alert">${esc(msg)}</p></div>`;
    $('#gConnect').onclick = async e => { const b = e.currentTarget; b.disabled = true; b.textContent = '연결하는 중'; try { await D.connect(); showGate(L.has() ? 'enter' : 'new'); } catch (x) { showGate('connect', x.message === 'login' ? '다시 연결해 주세요.' : x.message); } }; return;
  }
  const T = { enter: ['비번 4자리', ''], new: ['새 비번 4자리', '이 앱을 열 때마다 쓸 숫자를 정해 주세요.'], again: ['한 번 더 눌러 주세요', '같은 숫자를 다시 누르면 정해집니다.'] }[mode];
  g.innerHTML = `<div class="gatebox"><h1>${T[0]}</h1><p>${T[1]}</p><div class="dots" aria-hidden="true">${'<i></i>'.repeat(4)}</div><p class="err" role="alert">${esc(msg)}</p><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '지움'].map(k => k === '' ? '<span></span>' : `<button data-k="${k}">${k}</button>`).join('')}</div>${mode === 'enter' ? '<button class="link" id="forgot">비번을 잊었어요</button>' : ''}</div>`;
  $$('.pad button', g).forEach(b => b.onclick = () => key(b.dataset.k));
  if ($('#forgot')) $('#forgot').onclick = async () => { try { await D.connect('select_account'); await L_reset(); } catch (e) { showGate('enter', '구글 계정을 확인해야 새로 정할 수 있습니다.'); } };
}
const L_reset = async () => showGate('new', '구글 계정을 확인했습니다. 새 비번을 정해 주세요.');
async function key(k) {
  const err = $('.gatebox .err'); if (!err || $('.gatebox').dataset.busy) return;
  if (gate === 'enter' && L.waitLeft()) { err.textContent = `${L.waitLeft()}초 뒤에 다시 눌러 주세요.`; return; }
  if (k === '지움') code = code.slice(0, -1); else if (code.length < 4) code += k;
  $$('.dots i').forEach((d, i) => d.classList.toggle('on', i < code.length)); if (code.length < 4) return;
  const c = code, box = $('.gatebox'); box.dataset.busy = 1; if (gate === 'enter') D.silent();
  if (gate === 'new') { first = c; showGate('again'); return; }
  if (gate === 'again') { if (c !== first) return showGate('new', '두 숫자가 달랐습니다. 처음부터 다시 정해 주세요.'); await L.setCode(c); D.touch(); return enter(); }
  if (await L.check(c)) return enter();
  box.classList.add('no'); setTimeout(() => showGate('enter', L.waitLeft() ? `여러 번 틀려서 ${L.waitLeft()}초 동안 쉬어 갑니다.` : '비번이 다릅니다.'), 350);
}
function enter() { unlocked = true; $('#gate').hidden = true; $('#gate').innerHTML = ''; $('#app').hidden = false; draw(); setTimeout(() => I.healPacks().catch(() => {}), 6000); setTimeout(autoCheck, 1500); }
const lock = () => { if (unlocked && L.has()) showGate('enter'); };
let hidAt = 0; document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hidAt = Date.now(); else if (unlocked && !I.job.on && hidAt && Date.now() - hidAt > ui.idle * 60000) lock(); });

/* ───── 목록 고르기 ───── */
const rise = i => i.hist?.length > 1 ? i.h - i.hist.at(-2)[1] : 0;
const rnd = id => { let h = v.seed * 2654435761 >>> 0; for (let i = 0; i < 8; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0; return h; };
const upDays = i => ageDays(i.a) ? ageDays(i.a) + Math.max(0, (Date.now() - new Date(i.d)) / 864e5) : 1e9;
/* 인기 단추 세 개. 분야나 찾는 말과 함께 걸리고, 단추의 숫자는 지금 보는 곳에서 맞는 장수입니다. */
const HITS = [['y1', '1년 안 1만 이상'], ['y3', '1년 안 3만 이상'], ['o10', '1년 이상 10만 이상']]; let nHit = {};
function pick() {
  const q = v.q.trim().normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean);
  let l = [...S.items.values()].filter(i => v.kind === 'trash' ? i.del && !i.gone : !i.del);
  if (v.kind === 'star') l = l.filter(i => i.star); if (v.kind === 'new') { const m = Math.max(0, ...l.map(i => i.add)); l = l.filter(i => i.add > m - 3 * 864e5); }
  if (v.b) l = l.filter(i => i.b === v.b); if (v.f) l = l.filter(i => i.f === v.f); if (v.tag) l = l.filter(i => i.tags?.includes(v.tag));
  if (v.color >= 0) l = l.filter(i => hasColor(i, v.color)); if (v.shape) l = l.filter(i => shape(i) === v.shape); if (v.age) l = l.filter(i => upDays(i) <= v.age); if (v.min) l = l.filter(i => i.h >= v.min);
  if (q.length) l = l.filter(i => { const s = [i.n, i.f, i.b, i.memo, ...(i.tags || [])].join(' ').toLowerCase(); return q.every(w => s.includes(w)); });
  if (v.ai) l = l.filter(i => (i.ai === 1) === (v.ai === 'y'));
  nHit = Object.fromEntries(HITS.map(h => [h[0], l.filter(i => isHit(i, h[0])).length])); if (v.hit) l = l.filter(i => isHit(i, v.hit));
  const by = { day: (a, b) => perDay(b) - perDay(a), heart: (a, b) => b.h - a.h, add: (a, b) => b.add - a.add || b.h - a.h, fresh: (a, b) => upDays(a) - upDays(b), rise: (a, b) => rise(b) - rise(a) || b.h - a.h, name: (a, b) => (a.f + a.n).localeCompare(b.f + b.n, 'ko'), mix: (a, b) => rnd(a.id) - rnd(b.id) };
  return l.sort(by[ui.sort] || by.day);
}
const nFilter = () => !!v.hit + !!v.ai + (v.color >= 0) + !!v.shape + !!v.age + !!v.min + !!v.tag;
function go(x) { Object.assign(v, { page: 'grid', kind: 'all', b: '', f: '' }, x); draw(); $('#scroll').scrollTop = 0; }
function draw() { if (!unlocked) return; drawSide(); drawNav(); drawSync(); drawFilters(); drawPage(); }
function tree() { const t = new Map(); for (const i of live()) { if (!t.has(i.b)) t.set(i.b, { n: 0, f: new Map() }); const x = t.get(i.b); x.n++; x.f.set(i.f, (x.f.get(i.f) || 0) + 1); } return [...t].sort((a, b) => b[1].n - a[1].n); }
const side = (id, ic, t, n, on) => `<button class="row${on ? ' on' : ''}" data-go="${id}">${ic}<span>${t}</span>${n === '' ? '' : `<b>${fmt(n)}</b>`}</button>`;
function treeHtml() { return tree().map(([b, x]) => { const on = v.page === 'grid' && v.b === b, open = v.open === b || on; return `<div class="grp"><button class="row${on && !v.f ? ' on' : ''}" data-b="${esc(b)}" aria-expanded="${open}"><span>${esc(b)}</span><b>${fmt(x.n)}</b></button>${open ? `<div class="subs">${[...x.f].sort((p, q) => q[1] - p[1]).map(([f, n]) => `<button class="row sub${on && v.f === f ? ' on' : ''}" data-b="${esc(b)}" data-f="${esc(f)}"><span>${esc(f)}</span><b>${n}</b></button>`).join('')}</div>` : ''}</div>`; }).join(''); }
function drawSide() {
  const l = live(), g = v.page === 'grid', y = $('#side .menu')?.scrollTop || 0;
  $('#side').innerHTML = `<div class="brand"><img src="icons/icon-192.png" alt="" width="28" height="28"><strong>핀 서랍</strong></div>
  <div class="menu">${side('all', IC.all, '모든 그림', l.length, g && v.kind === 'all' && !v.b)}${side('star', IC.heart, '찜한 그림', l.filter(i => i.star).length, g && v.kind === 'star')}${side('new', IC.new, '최근에 넣은 그림', '', g && v.kind === 'new')}
  <h2>분야</h2>${treeHtml() || '<p class="mute">아직 그림이 없습니다.</p>'}</div>
  <div class="foot">${side('add', IC.add, '새 그림 넣기', '', v.page === 'add')}${side('stat', IC.stat, '분야별 인기', '', v.page === 'stat')}${side('trash', IC.trash, '휴지통', [...S.items.values()].filter(i => i.del && !i.gone).length, g && v.kind === 'trash')}${side('set', IC.gear, '설정', '', v.page === 'set')}</div>`; $('#side .menu').scrollTop = y;
}
function drawNav() { const g = v.page === 'grid'; $('#nav').innerHTML = [['all', IC.all, '모두', g && v.kind === 'all' && !v.b], ['fields', IC.drawer, '분야', v.page === 'fields' || g && v.b], ['star', IC.heart, '찜', g && v.kind === 'star'], ['add', IC.add, '넣기', v.page === 'add'], ['more', IC.more, '더보기', ['more', 'stat', 'set'].includes(v.page) || v.kind === 'trash']].map(([id, ic, t, on]) => `<button data-go="${id}" class="${on ? 'on' : ''}"${on ? ' aria-current="page"' : ''}>${ic}<span>${t}</span></button>`).join(''); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go],[data-b]'); if (!b || !unlocked) return;
  if (b.dataset.b !== undefined) { const same = v.page === 'grid' && v.b === b.dataset.b && !v.f && !b.dataset.f; if (same && v.open !== b.dataset.b) { go({}); return; } v.open = ''; go({ b: b.dataset.b, f: b.dataset.f || '' }); return; }
  const k = b.dataset.go; if (['all', 'star', 'new', 'trash'].includes(k)) go({ kind: k }); else { v.page = k; draw(); $('#scroll').scrollTop = 0; }
});
const SY = { off: '연결 안 됨', busy: '맞추는 중', ok: '저장됨', login: '다시 연결', offline: '인터넷 없음', error: '다시 시도' };
function drawSync() { const b = $('#sync'); b.className = 'sync ' + D.state; b.innerHTML = `<i></i><span>${SY[D.state]}${N.waiting() && D.state !== 'ok' ? ` (${N.waiting()}장 대기)` : ''}</span>`; b.setAttribute('aria-label', '구글드라이브 ' + SY[D.state]); }
$('#sync').onclick = async () => { try { if (!D.ready()) await D.connect(D.linked() ? '' : 'select_account'); else await D.sync(); toast('구글드라이브와 맞췄습니다.'); wants.clear(); paint(true); } catch (e) { toast(e.message === 'login' ? '한 번 더 눌러 연결해 주세요.' : e.message); } };
D.onState(() => { if (unlocked) drawSync(); if (D.state === 'ok') { wants.clear(); if (unlocked) paint(); } });

/* ───── 거르기 ───── */
const AGES = [[30, '한 달 안'], [91, '석 달 안'], [183, '반년 안'], [366, '1년 안']], MINS = [[1000, '1천 넘음'], [5000, '5천 넘음'], [10000, '1만 넘음'], [50000, '5만 넘음']], SH = [['tall', '세로'], ['wide', '가로'], ['square', '정사각']];
function drawFilters() {
  const chip = (k, val, t, on) => `<button class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-set="${k}" data-val="${esc(val)}">${esc(t)}</button>`, tags = [...new Set(live().flatMap(i => i.tags || []))].sort((a, b) => a.localeCompare(b, 'ko'));
  $('#filters').innerHTML = `<div class="fl"><h3>색</h3><div class="cols">${COLORS.map((c, i) => `<button class="dot${v.color === i ? ' on' : ''}" style="--c:${c[2]}" data-set="color" data-val="${i}" aria-label="${c[1]}" title="${c[1]}" aria-pressed="${v.color === i}"></button>`).join('')}</div></div>
  <div class="fl"><h3>올라온 때</h3>${AGES.map(a => chip('age', a[0], a[1], v.age === a[0])).join('')}</div><div class="fl"><h3>하트</h3>${MINS.map(a => chip('min', a[0], a[1], v.min === a[0])).join('')}</div>
  <div class="fl"><h3>모양</h3>${SH.map(a => chip('shape', a[0], a[1], v.shape === a[0])).join('')}</div><div class="fl"><h3>AI</h3>${chip('ai', 'y', 'AI만', v.ai === 'y')}${chip('ai', 'n', 'AI 표시 없는 것만', v.ai === 'n')}${aiLeft()}</div>${tags.length ? `<div class="fl"><h3>태그</h3>${tags.map(t => chip('tag', t, t, v.tag === t)).join('')}</div>` : ''}${nFilter() ? '<button class="link" id="fclear">거르기 모두 풀기</button>' : ''}`;
  $('#fcount').textContent = nFilter() || ''; if ($('#fclear')) $('#fclear').onclick = clearF;
}
/* 핀터레스트 주소가 있는 그림 가운데 AI 표시를 아직 확인하지 않은 장수 */
const aiLeft = () => { const l = live().filter(i => /^\d+$/.test(i.pin)), n = l.filter(i => i.ai === undefined).length; return n ? `<span class="mute">확인 ${fmt(l.length - n)} / ${fmt(l.length)}장</span>` : ''; };
const markAi = l => { const on = !l.every(i => i.ai === 1); l.forEach(i => { i.ai = on ? 1 : 0; i.aim = 1; }); return S.save(l).then(() => toast(on ? `${l.length}장에 AI 표시를 붙였습니다.` : `${l.length}장의 AI 표시를 뺐습니다.`)); };
const clearF = () => { Object.assign(v, { color: -1, shape: '', age: 0, min: 0, tag: '', hit: '', ai: '' }); draw(); };
$('#filters').onclick = e => { const b = e.target.closest('[data-set]'); if (!b) return; const k = b.dataset.set, x = ['color', 'age', 'min'].includes(k) ? +b.dataset.val : b.dataset.val; v[k] = v[k] === x ? (k === 'color' ? -1 : k === 'age' || k === 'min' ? 0 : '') : x; v.page = 'grid'; draw(); $('#scroll').scrollTop = 0; };
$('#btnFilter').onclick = e => { const f = $('#filters'); f.hidden = !f.hidden; e.currentTarget.setAttribute('aria-expanded', !f.hidden); layout(); };
$('#sort').innerHTML = SORTS.map(s => `<option value="${s[0]}">${s[1]}</option>`).join(''); $('#sort').value = ui.sort;
$('#sort').onchange = e => { ui.sort = e.target.value; if (ui.sort === 'mix') v.seed = Date.now() % 1e6 | 1; keep(); v.page = 'grid'; drawPage(); $('#scroll').scrollTop = 0; };
let qT; $('#q').oninput = e => { clearTimeout(qT); qT = setTimeout(() => { v.q = e.target.value; if (v.page !== 'grid') { v.page = 'grid'; drawSide(); drawNav(); } drawPage(); $('#scroll').scrollTop = 0; }, 120); };
$('#zoom').value = ui.col; $('#zoom').oninput = e => { ui.col = +e.target.value; keep(); layout(); };

/* ───── 벽돌 배치. 화면에 보이는 그림만 그려서 수천 장이어도 가볍습니다. ───── */
let boxes = [], tall = 0; const cells = new Map(), urls = new Map(), wants = new Set();
function drawPage() {
  const g = v.page === 'grid'; $('#grid').hidden = !g; $('#page').hidden = g; $('#crumb').hidden = !g; $('#notice').innerHTML = '';
  if (!g) { cells.forEach(c => c.remove()); cells.clear(); PAGES[v.page]?.($('#page')); return; }
  shown = pick(); const name = v.kind === 'trash' ? '휴지통' : v.kind === 'star' ? '찜한 그림' : v.kind === 'new' ? '최근에 넣은 그림' : v.f || v.b || '모든 그림';
  $('#crumb').innerHTML = `<h1>${v.f ? `<button class="link" data-b="${esc(v.b)}">${esc(v.b)}</button> ` : ''}${esc(name)}</h1><span>${fmt(shown.length)}장</span>${v.kind === 'trash' && shown.length ? '<button class="link" id="empty">휴지통 비우기</button>' : ''}`;
  if (v.kind !== 'trash') $('#crumb').insertAdjacentHTML('beforeend', `<div class="hits" role="group" aria-label="하트 많은 그림만 보기">${HITS.map(h => `<button class="chip${v.hit === h[0] ? ' on' : ''}" data-hit="${h[0]}" aria-pressed="${v.hit === h[0]}">${h[1]} <b>${fmt(nHit[h[0]])}</b></button>`).join('')}<button class="chip byday${ui.sort === 'day' ? ' on' : ''}" id="byday" aria-pressed="${ui.sort === 'day'}" title="하루에 받은 하트가 많은 순서로 보기">하루 높은 순</button></div>`);
  if ($('#byday')) $('#byday').onclick = () => { const x = $('.hits').scrollLeft, on = ui.sort === 'day'; if (!on) ui.was = ui.sort; $('#sort').value = on ? ui.was || 'heart' : 'day'; $('#sort').onchange({ target: $('#sort') }); $('.hits').scrollLeft = x; $('#byday').focus({ preventScroll: true }); };
  $$('[data-hit]').forEach(b => { b.onclick = () => { const h = b.dataset.hit, x = $('.hits').scrollLeft; v.hit = v.hit === h ? '' : h; drawFilters(); drawPage(); $('#scroll').scrollTop = 0; $('.hits').scrollLeft = x; $(`[data-hit="${h}"]`).focus({ preventScroll: true }); }; });
  if ($('#empty')) $('#empty').onclick = emptyTrash;
  if (!shown.length) $('#notice').innerHTML = S.items.size === 0 ? `<div class="blank"><h2>서랍이 비어 있습니다</h2><p>PC에서 모아 둔 그림 폴더를 고르면 구글드라이브로 올리면서 분야별로 정리합니다.</p><button class="btn main" data-go="add">새 그림 넣기</button></div>` : `<div class="blank"><h2>${v.kind === 'trash' ? '휴지통이 비어 있습니다' : v.kind === 'star' && !nFilter() && !v.q ? '아직 찜한 그림이 없습니다' : '맞는 그림이 없습니다'}</h2><p>${v.kind === 'star' && !v.q ? '그림에서 하트를 누르면 여기에 모입니다.' : nFilter() || v.q ? '찾는 말이나 거르기를 바꿔 보세요.' : ''}</p>${nFilter() ? '<button class="btn" id="nclear">거르기 모두 풀기</button>' : ''}</div>`;
  if ($('#nclear')) $('#nclear').onclick = clearF; layout();
}
function layout() {
  if (v.page !== 'grid' || !unlocked) return; const g = $('#grid'), W = g.clientWidth; if (!W) return;
  const gap = W < 620 ? 8 : 14, cap = 46, n = W < 620 ? 2 : Math.max(2, Math.round((W + gap) / (ui.col + gap))), cw = (W - gap * (n - 1)) / n, hs = Array(n).fill(0);
  boxes = shown.map(i => { let c = 0; for (let k = 1; k < n; k++) if (hs[k] < hs[c] - .5) c = k; const h = Math.min(cw * i.ht / i.w, cw * 2.4), b = { i, x: c * (cw + gap), y: hs[c], w: cw, h: h + cap, p: h }; hs[c] += b.h + gap; return b; });
  tall = Math.max(0, ...hs); g.style.height = tall + 'px'; paint(true);
}
let raf = 0;
function paint(fresh) {
  if (v.page !== 'grid') return; const s = $('#scroll'), off = $('#grid').offsetTop, a = s.scrollTop - off - 900, z = s.scrollTop - off + s.clientHeight + 1300, on = new Set();
  for (const b of boxes) {
    if (b.y + b.h < a || b.y > z) continue; const i = b.i; on.add(i.id); let c = cells.get(i.id);
    if (!c) { c = document.createElement('article'); c.dataset.id = i.id; cells.set(i.id, c); $('#grid').append(c); c.dataset.t = ''; }
    if (fresh || c.dataset.t !== String(i.t)) {
      if (c.dataset.t !== String(i.t)) { c.dataset.t = i.t; const p = perDay(i), up = rise(i); c.innerHTML = `<button class="pic" aria-label="${esc(i.f + ' ' + i.n)} 크게 보기"><img alt="" draggable="false"></button>${i.ai === 1 ? '<span class="aib" title="AI로 만들거나 고친 그림">AI</span>' : ''}<button class="star${i.star ? ' on' : ''}" aria-label="찜" aria-pressed="${!!i.star}">${IC.heart}</button><div class="cap"><b>${esc(i.n)}</b><span>${i.h ? `<em>♥ ${fmt(i.h)}</em>${ageDays(i.a) ? ` <b class="age" title="올라온 지 ${ageText(i.a)}">${esc(i.a)}</b>` : ''}${p ? ` 하루 ${fmt(Math.round(p))}` : ''}${up > 0 ? ` <i>+${fmt(up)}</i>` : ''}` : esc(i.f)}</span></div>`; }
      c.style.cssText = `transform:translate(${b.x}px,${b.y}px);width:${b.w}px;height:${b.h}px`; $('.pic', c).style.height = b.p + 'px';
    }
    c.classList.toggle('sel', !!sel?.has(i.id)); const im = $('img', c); if (!im.src) thumb(i).then(u => { if (u && !im.src) { im.onload = () => im.classList.add('in'); im.src = u; } });
  }
  for (const [id, c] of cells) if (!on.has(id)) { c.remove(); cells.delete(id); }
}
async function thumb(i) {
  if (urls.has(i.id)) return urls.get(i.id); if (wants.has(i.id)) return '';
  let b = await S.getThumb(i.id);
  if (!b) { wants.add(i.id); try { b = i.pk ? (await D.loadPack(i.pk)).get(i.id) : i.fid && await D.download(i.fid); } catch { return ''; } if (!b) return ''; wants.delete(i.id); if (!i.pk) S.putThumbs([[i.id, b]]); setTimeout(() => paint(), 0); }
  if (urls.has(i.id)) return urls.get(i.id); const u = URL.createObjectURL(b); urls.set(i.id, u);
  if (urls.size > 700) for (const [k, x] of urls) { if (urls.size <= 500) break; if (!cells.has(k) && k !== cur?.id) { URL.revokeObjectURL(x); urls.delete(k); } } return u;
}
$('#scroll').addEventListener('scroll', () => { raf ||= requestAnimationFrame(() => { raf = 0; paint(); }); }, { passive: true });
let lastW = 0; new ResizeObserver(() => { const w = $('#grid').clientWidth; if (w !== lastW) { lastW = w; layout(); } else paint(); }).observe($('#scroll'));
let holdT, held = false;
$('#grid').addEventListener('pointerdown', e => { const c = e.target.closest('article'); held = false; clearTimeout(holdT); if (c && !sel) { const x = e.clientX, y = e.clientY; holdT = setTimeout(() => { held = true; sel = new Set([c.dataset.id]); pickbar(); }, 550); const mv = m => { if (Math.hypot(m.clientX - x, m.clientY - y) > 9) { clearTimeout(holdT); removeEventListener('pointermove', mv); } }; addEventListener('pointermove', mv); } });
['pointerup', 'pointercancel'].forEach(t => addEventListener(t, () => clearTimeout(holdT))); $('#grid').addEventListener('contextmenu', e => { if (held) e.preventDefault(); });
$('#grid').addEventListener('click', e => {
  const c = e.target.closest('article'); if (!c) return; const i = S.items.get(c.dataset.id); if (held) { held = false; return; }
  if (sel || e.ctrlKey || e.metaKey) { sel ||= new Set(); sel.has(i.id) ? sel.delete(i.id) : sel.add(i.id); pickbar(); return; }
  if (e.target.closest('.star')) { star([i]); return; } show(i, shown);
});
const star = l => { const on = !l.every(i => i.star); l.forEach(i => { i.star = on ? 1 : 0; }); return S.save(l); };

/* ───── 여러 장 고르기 ───── */
$('#btnPick').onclick = () => { sel = sel ? null : new Set(); pickbar(); };
function pickbar() {
  const p = $('#pickbar'); p.hidden = !sel; document.body.classList.toggle('picking', !!sel); if (!sel) { paint(); return; }
  p.innerHTML = `<b>${sel.size}장 고름</b><button data-a="all">모두</button>${v.kind === 'trash' ? '<button data-a="back">되살리기</button>' : '<button data-a="star">찜</button><button data-a="tag">태그</button><button data-a="move">분야 바꾸기</button><button data-a="ai">AI 표시</button><button data-a="del">휴지통</button>'}<button data-a="x">그만</button>`; paint();
}
$('#pickbar').onclick = async e => {
  const a = e.target.dataset.a; if (!a) return; const l = [...sel].map(id => S.items.get(id)).filter(Boolean); if (a === 'x') { sel = null; return pickbar(); } if (a === 'all') { shown.forEach(i => sel.add(i.id)); return pickbar(); } if (!l.length) return toast('먼저 그림을 골라 주세요.');
  if (a === 'star') await star(l); if (a === 'del') await del(l); if (a === 'ai') await markAi(l); if (a === 'back') await restore(l); if (a === 'tag') return askTags(l); if (a === 'move') return askMove(l); sel = null; pickbar();
};
async function del(l) { const t = Date.now(); l.forEach(i => { i.del = t; }); await S.save(l); toast(`${l.length}장을 휴지통에 넣었습니다.`, '되돌리기', () => restore(l)); }
const restore = l => { l.forEach(i => { i.del = 0; }); return S.save(l); };
const dlg = (html, big) => { const b = $('#box'); b.className = 'box' + (big ? ' big' : ''); b.innerHTML = html; b.showModal(); return b; };
const close = () => $('#box').close(); $('#box').addEventListener('click', e => { if (e.target === e.currentTarget || e.target.closest('[data-x]')) close(); });
function ask(title, text, yes, danger) { return new Promise(ok => { const b = dlg(`<h2>${esc(title)}</h2><p>${text}</p><div class="acts"><button class="btn" data-x>취소</button><button class="btn main${danger ? ' danger' : ''}" id="yes">${esc(yes)}</button></div>`); let r = false; $('#yes').onclick = () => { r = true; b.close(); }; b.addEventListener('close', () => ok(r), { once: true }); }); }
function emptyTrash() { const l = [...S.items.values()].filter(i => i.del && !i.gone); ask('휴지통을 비울까요?', `${fmt(l.length)}장을 구글드라이브 휴지통으로 옮깁니다. 구글드라이브에서 30일 안에는 되살릴 수 있고, 그 뒤에는 완전히 지워집니다.`, '비우기', true).then(async y => { if (!y) return; if (!D.ready()) return toast('구글드라이브를 먼저 연결해 주세요.'); let n = 0; for (const i of l) { try { if (i.fid) await D.trash(i.fid); i.gone = 1; i.fid = ''; i.memo = ''; n++; } catch { break; } } await S.save(l.filter(i => i.gone)); S.delLocal(l.filter(i => i.gone).map(i => i.id)); toast(n === l.length ? '휴지통을 비웠습니다.' : `${n}장만 비웠습니다. 잠시 뒤 다시 해 주세요.`); }); }
function askTags(l) { const have = l.length === 1 ? (l[0].tags || []).join(', ') : ''; const all = [...new Set(live().flatMap(i => i.tags || []))].slice(0, 30); dlg(`<h2>태그</h2><form id="tf"><input id="tags" value="${esc(have)}" placeholder="예: 배경화면 후보, 따라 그리기" autocomplete="off"><p class="mute">쉼표로 여러 개를 적을 수 있습니다.</p><div class="chips">${all.map(t => `<button type="button" class="chip" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div><div class="acts"><button type="button" class="btn" data-x>취소</button><button class="btn main">저장</button></div></form>`); $('#tags').focus(); $$('#box .chip').forEach(c => c.onclick = () => { const x = $('#tags'); x.value = [x.value.trim().replace(/,$/, ''), c.dataset.t].filter(Boolean).join(', '); }); $('#tf').onsubmit = async e => { e.preventDefault(); const t = $('#tags').value.split(',').map(s => s.trim()).filter(Boolean); l.forEach(i => { i.tags = [...new Set(l.length === 1 ? t : [...(i.tags || []), ...t])]; }); await S.save(l); close(); sel = null; pickbar(); if (cur) info(); }; }
function askMove(l) { const o = tree(), one = l[0]; dlg(`<h2>분야 바꾸기</h2><form id="mf"><label>큰 분야<input id="mb" list="lb" value="${esc(one.b)}" required maxlength="30"></label><label>분야<input id="mm" list="lf" value="${esc(one.f)}" required maxlength="30"></label><datalist id="lb">${o.map(x => `<option value="${esc(x[0])}">`).join('')}</datalist><datalist id="lf">${o.flatMap(x => [...x[1].f.keys()]).map(f => `<option value="${esc(f)}">`).join('')}</datalist>${l.length === 1 ? `<label>이름<input id="mn" value="${esc(one.n)}" required maxlength="60"></label>` : ''}<div class="acts"><button type="button" class="btn" data-x>취소</button><button class="btn main">바꾸기</button></div></form>`); $('#mf').onsubmit = async e => { e.preventDefault(); const b = $('#mb').value.trim(), f = $('#mm').value.trim(), n = $('#mn')?.value.trim(); if (!b || !f) return; l.forEach(i => { i.b = b; i.f = f; if (n) i.n = n; }); await S.save(l); close(); sel = null; pickbar(); if (cur) info(); if (D.ready()) (async () => { for (const i of l) if (i.fid) await D.moveFile(i.fid, b, fileName(i)); })().catch(() => {}); }; }

/* ───── 크게 보기 ───── */
let cur = null, ring = [], fullUrl = '', turn = 0;
const view = $('#view');
function show(i, list) { ring = list; cur = i; if (!view.open) { view.innerHTML = `<div class="stage"><img id="big" alt="" draggable="false"><button class="vb x" data-v="x" aria-label="닫기">${IC.close}</button><button class="vb l" data-v="l" aria-label="앞 그림">${IC.left}</button><button class="vb r" data-v="r" aria-label="다음 그림">${IC.right}</button><p class="vstat"></p></div><aside class="info" id="info"></aside>`; view.showModal(); history.pushState({ v: 1 }, ''); } full(); info(); }
async function getFull(i) { let b = await S.getFull(i.id); if (!b) { b = await D.download(i.fid); S.putFull(i.id, b); } return b; }
async function full() {
  const t = ++turn, i = cur, im = $('#big'), st = $('.vstat'); im.classList.remove('zoom'); im.alt = i.f + ' ' + i.n; st.textContent = ''; const u = await thumb(i); if (t !== turn) return; if (u) im.src = u; else im.removeAttribute('src'); im.style.aspectRatio = i.w + '/' + i.ht; im.style.setProperty('--w', i.w + 'px');
  try { const b = await getFull(i); if (t !== turn) return; const n = URL.createObjectURL(b); im.src = n; if (fullUrl) URL.revokeObjectURL(fullUrl); fullUrl = n; const k = ring.indexOf(i), nx = ring[k + 1]; if (nx && D.ready()) S.getFull(nx.id).then(x => x || getFull(nx)).catch(() => {}); }
  catch (e) { if (t === turn) st.textContent = e.login ? '작은 미리보기입니다. 구글드라이브를 다시 연결하면 원본이 보입니다.' : '작은 미리보기입니다. 인터넷이 연결되면 원본이 보입니다.'; }
}
function info() {
  const i = cur; if (!i || !view.open) return; const p = perDay(i), near = similar(i, live()), row = (a, b) => b ? `<div><dt>${a}</dt><dd>${b}</dd></div>` : '';
  $('#info').innerHTML = `<h2>${esc(i.n)}</h2><p class="mute">${esc(i.b)}, ${esc(i.f)}${i.ai === 1 ? ' <b class="ait">AI</b>' : ''}</p>${i.h ? `<div class="nums"><div><b>${fmt(i.h)}</b><span>하트</span></div>${p ? `<div><b>${fmt(Math.round(p))}</b><span>하루 하트</span></div>` : ''}</div>` : ''}
  <div class="acts2"><button class="btn${i.star ? ' starred' : ''}" data-i="star" aria-pressed="${!!i.star}">${i.star ? '찜함' : '찜'}</button><button class="btn" data-i="save">내려받기</button>${/^\d+$/.test(i.pin) ? `<a class="btn" href="https://www.pinterest.com/pin/${i.pin}/" target="_blank" rel="noopener noreferrer">핀터레스트에서 보기</a>` : ''}<button class="btn" data-i="tag">태그</button><button class="btn" data-i="move">분야·이름 바꾸기</button><button class="btn" data-i="ai" aria-pressed="${i.ai === 1}">${i.ai === 1 ? 'AI 표시 빼기' : 'AI 표시 붙이기'}</button><button class="btn" data-i="del">${i.del ? '되살리기' : '휴지통'}</button></div>
  ${i.tags?.length ? `<div class="chips">${i.tags.map(t => `<button class="chip" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
  <label class="memo">메모<textarea id="memo" rows="2" placeholder="왜 좋은지, 어디에 쓸지 적어 두세요">${esc(i.memo || '')}</textarea></label>
  <dl>${row('올라온 지', ageText(i.a) && `${ageText(i.a)} (조사한 날 기준)`)}${row('조사한 날', i.d)}${row('크기', `${fmt(i.w)} × ${fmt(i.ht)}`)}${i.hist?.length > 1 ? row('하트 변화', i.hist.map(h => `${h[0].slice(2)} ${fmt(h[1])}`).join('<br>')) : ''}</dl>
  ${near.length ? `<h3>비슷한 그림</h3><div class="near">${near.map(x => `<button data-n="${x.id}" aria-label="${esc(x.n)}"><img alt=""></button>`).join('')}</div>` : ''}`;
  near.forEach(x => thumb(x).then(u => { const m = $(`[data-n="${x.id}"] img`); if (m && u) m.src = u; })); $('#memo').onchange = e => { i.memo = e.target.value.trim(); S.save([i]); };
}
const step = d => { const k = ring.indexOf(cur) + d; if (ring[k]) { flushMemo(); cur = ring[k]; full(); info(); $('#info').scrollTop = 0; view.scrollTop = 0; } };
const flushMemo = () => { const m = $('#memo'); if (m && cur && m.value.trim() !== (cur.memo || '')) { cur.memo = m.value.trim(); S.save([cur]); } };
view.addEventListener('click', async e => {
  const b = e.target.closest('[data-v],[data-i],[data-n],[data-tag]'); if (!b) { if (e.target.id === 'big' && !swiped) e.target.classList.toggle('zoom'); return; } const d = b.dataset;
  if (d.v === 'x') view.close(); if (d.v === 'l') step(-1); if (d.v === 'r') step(1); if (d.n) { flushMemo(); show(S.items.get(d.n), ring.some(x => x.id === d.n) ? ring : [...ring, S.items.get(d.n)]); view.scrollTop = 0; $('#info').scrollTop = 0; }
  if (d.tag) { view.close(); go({ tag: d.tag }); } if (d.i === 'star') { await star([cur]); info(); } if (d.i === 'ai') { await markAi([cur]); info(); } if (d.i === 'tag') askTags([cur]); if (d.i === 'move') askMove([cur]);
  if (d.i === 'del') { const i = cur; if (i.del) { await restore([i]); view.close(); } else { const k = ring.indexOf(i), nx = ring[k + 1] || ring[k - 1]; ring = ring.filter(x => x !== i); await del([i]); if (nx) { cur = nx; full(); info(); } else view.close(); } }
  if (d.i === 'save') { try { const u = URL.createObjectURL(await getFull(cur)), a = document.createElement('a'); a.href = u; a.download = fileName(cur); a.click(); setTimeout(() => URL.revokeObjectURL(u), 30000); } catch { toast('구글드라이브를 연결한 뒤 다시 눌러 주세요.'); } }
});
view.addEventListener('close', () => { flushMemo(); cur = null; turn++; if (history.state?.v) history.back(); }); addEventListener('popstate', () => { if (view.open) view.close(); });
let sx = 0, sy = 0, swiped = false; view.addEventListener('touchstart', e => { swiped = false; if (e.touches.length === 1 && e.target.closest('.stage') && !$('#big').classList.contains('zoom')) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } else sx = 0; }, { passive: true });
view.addEventListener('touchend', e => { if (!sx) return; const x = e.changedTouches[0].clientX - sx, y = e.changedTouches[0].clientY - sy; if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.4) { swiped = true; setTimeout(() => { swiped = false; }, 350); step(x < 0 ? 1 : -1); } });
addEventListener('keydown', e => {
  if (!$('#gate').hidden) { if (/^\d$/.test(e.key)) key(e.key); if (e.key === 'Backspace') key('지움'); return; } if (e.target.matches('input,textarea,select')) return;
  if (view.open && !$('#box').open) { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); if (e.key === 'f' || e.key === 'ㄹ') star([cur]).then(info); } else if (e.key === '/') { e.preventDefault(); $('#q').focus(); } else if (e.key === 'Escape' && sel) { sel = null; pickbar(); }
});

/* ───── 새 그림 넣기 ───── */
const canDir = 'showDirectoryPicker' in window; let found = null;
const jobHtml = () => { const j = I.job; if (!j.total) return ''; const pc = Math.round(j.done / j.total * 100); return `<div class="job"><div class="bar"><i style="width:${pc}%"></i></div><p><b>${fmt(j.done)} / ${fmt(j.total)}장</b> 새로 넣음 ${fmt(j.added)}, 하트 숫자 고침 ${fmt(j.updated)}, 이미 있음 ${fmt(j.same)}${j.failed.length ? `, 못 넣음 ${j.failed.length}` : ''}</p>${j.on ? '<button class="btn" id="stop">멈추기</button><p class="mute">끝날 때까지 이 화면을 켜 두세요. 중간에 닫혀도 다음에 남은 것만 이어서 올립니다.</p>' : `<p>${esc(j.note || '모두 끝났습니다.')}</p>`}${j.failed.length ? `<details><summary>못 넣은 그림 보기</summary><ul>${j.failed.slice(0, 50).map(f => `<li>${esc(f[0])}: ${esc(f[1])}</li>`).join('')}</ul></details>` : ''}</div>`; };
let tellT = 0; const tell = () => { if (tellT && I.job.on) return; tellT = setTimeout(() => { tellT = 0; const j = $('#job'); if (j && v.page === 'add') { j.innerHTML = jobHtml(); if ($('#stop')) $('#stop').onclick = () => { I.job.stop = true; }; } }, 200); };
async function begin(scan) { if (I.job.on) return toast('이미 넣는 중입니다.'); if (!D.ready()) { try { await D.connect(D.linked() ? '' : 'select_account'); } catch (e) { return toast(e.message === 'login' ? '구글드라이브를 먼저 연결해 주세요.' : e.message); } } if (!scan.files.length) return toast('넣을 그림이 없습니다.'); v.page = 'add'; draw(); found = null; await I.run(scan, tell); draw(); const j = I.job; toast(j.note || (j.added ? `새 그림 ${fmt(j.added)}장을 넣었습니다.` : '새 그림이 없습니다. 모두 이미 들어 있습니다.')); }
async function handle(ask = true, mode = 'read') { const h = S.kv.dir; if (!h) return null; if (await h.queryPermission({ mode }) === 'granted') return h; return ask && await h.requestPermission({ mode }) === 'granted' ? h : null; }
async function chooseDir() { if (!canDir) { $('#folder').click(); return; } try { const h = await showDirectoryPicker({ id: 'pins', mode: 'read' }); await S.setKv('dir', h); await fromDir(); } catch (e) { if (e.name !== 'AbortError') toast('폴더를 열지 못했습니다.'); } }
async function fromDir() { try { const h = await handle(); if (!h) return toast('폴더를 읽도록 허용해 주세요.'); await begin(await I.scanHandle(h)); } catch (e) { toast(e.name === 'NotFoundError' ? '폴더를 찾지 못했습니다. 폴더를 다시 골라 주세요.' : e.message); } }
const take = async l => { try { await begin(await I.scanList(l)); } catch (e) { toast('그림을 읽지 못했습니다. 다시 골라 주세요.'); } };
$('#files').onchange = async e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) take(l); }; $('#folder').onchange = async e => { const l = [...e.target.files]; if (l.length) take(l); };
/* PC에서 열면 정해 둔 폴더에 새 그림이 생겼는지 스스로 확인합니다. */
async function autoCheck() { try { const h = canDir && await handle(false); if (!h || I.job.on) return; const s = await I.scanHandle(h), seen = S.kv.seen || {}; let n = 0; for (const f of s.files) { const x = await f.get(); if (!seen[[...f.path.map(p => p.normalize('NFC')), f.name].join('/') + '|' + x.size + '|' + x.lastModified]) n++; } if (n) { found = [n, s]; toast(`폴더에 새 그림 ${fmt(n)}장이 있습니다.`, '넣기', () => begin(s)); if (v.page === 'add') draw(); } } catch {} }
async function clean() {
  const h = await handle(true, 'readwrite').catch(() => null); if (!h) return toast('폴더를 고치도록 허용해야 PC 사본을 지울 수 있습니다.'); if (!D.ready()) return toast('구글드라이브를 먼저 연결해 주세요.');
  const s = await I.scanHandle(h); if (!s.files.length) return toast('PC 폴더에 남은 그림이 없습니다.'); dlg('<h2>확인하는 중</h2><p id="vn">드라이브에 올라간 그림과 PC 그림을 한 장씩 견주고 있습니다.</p>');
  let r; try { r = await I.verify(s, (a, b) => { if ($('#vn')) $('#vn').textContent = `${fmt(a)} / ${fmt(b)}장 확인`; }); } catch (e) { close(); return toast('확인하지 못했습니다. ' + e.message); } close(); if (!r.ok.length) return toast('드라이브에서 확인된 그림이 없어 지우지 않았습니다.');
  if (!await ask('PC에 있는 그림을 지울까요?', `<b>${fmt(r.ok.length)}장(${fmt(Math.round(r.size / 1048576))}MB)</b>이 구글드라이브에 똑같이 있는 것을 확인했습니다. PC 폴더 「${esc(h.name)}」에서 이 그림들을 지웁니다. <b>PC 휴지통에 남지 않으며 되돌릴 수 없습니다.</b> 구글드라이브의 그림은 그대로 있습니다.${r.no.length ? ` 확인되지 않은 ${fmt(r.no.length)}장은 남겨 둡니다.` : ''}`, 'PC에서 지우기', true)) return;
  let n = 0; for (const f of r.ok) { try { await f.dir.removeEntry(f.name); n++; } catch {} } toast(`PC에서 ${fmt(n)}장을 지웠습니다.`); draw();
}
const PAGES = {
  add(p) {
    const lg = S.kv.log || [], d = S.kv.dir, old = lg[0] ? Math.floor((Date.now() - lg[0].t) / 864e5) : -1;
    p.innerHTML = `<h1>새 그림 넣기</h1><p class="lead">그림을 구글드라이브에 올리고 분야별로 정리합니다. 이미 있는 그림은 알아보고 건너뜁니다.</p>${old >= 30 ? `<p class="warn">마지막으로 넣은 지 ${old}일 지났습니다. 새로 조사할 때가 되었습니다.</p>` : ''}
    <div class="drop" id="drop"><h2>${d ? `「${esc(d.name)}」 폴더` : '그림 폴더 고르기'}</h2><p>${found ? `새 그림 ${fmt(found[0])}장이 있습니다.` : d ? '폴더에 새로 생긴 그림만 골라 넣습니다.' : 'PC에서는 wall4k 안의 reference, pinterest, _top 폴더를 골라 주세요. 다음부터는 폴더를 기억합니다.'}</p><div class="acts">${d ? '<button class="btn main" id="again">새 그림 찾아 넣기</button><button class="btn" id="cd">다른 폴더 고르기</button>' : '<button class="btn main" id="cd">폴더 고르기</button>'}<button class="btn" id="cf">그림만 고르기</button></div><p class="mute wide-only">그림이나 폴더를 이 창으로 끌어다 놓거나, 복사한 그림을 붙여넣어도 됩니다.</p></div><div id="job">${jobHtml()}</div>
    <section><h2>핀터레스트에서 바로 담기</h2><p>PC 크롬: 핀터레스트 그림에 마우스를 올리면 나오는 [핀 서랍 추가]를 누르면 분야, 이름, 하트, 기간까지 저절로 담깁니다. 처음 한 번 <a href="pin-drawer-chrome.zip" download>크롬용 단추</a>를 설치해 주세요.</p><p>갤럭시: 그림이나 핀의 공유 단추에서 「핀 서랍」을 고르세요. 핀 주소만 공유하면 PC 크롬에서 핀 서랍을 열 때 그림이 담깁니다.</p><p>AI 표시: 단추를 설치한 PC 크롬에서 핀 서랍을 한 번 열어 두면, 이미 있는 그림도 핀터레스트의 「AI 수정」 표시를 하나씩 확인해 붙입니다. 약 5천 장에 7시간쯤 걸리고, 크롬을 껐다 켜도 이어서 합니다.</p><p class="mute">분야는 그림을 보고 정하며 다섯 장 중 네 장쯤 맞습니다. 틀리면 「분야·이름 바꾸기」로 고쳐 주세요.</p></section>
    ${d && canDir ? `<section><h2>PC 공간 비우기</h2><p>구글드라이브에 똑같은 그림이 올라간 것을 한 장씩 확인한 뒤, PC 폴더의 그림을 지웁니다. 지우기 전에 몇 장인지 먼저 보여 드립니다.</p><button class="btn" id="cl">확인하고 비우기</button></section>` : ''}
    ${lg.length ? `<section><h2>넣은 기록</h2><ul class="log">${lg.slice(0, 12).map(l => `<li><span>${day(l.t)}</span> 새 그림 ${fmt(l.add)}장${l.up ? `, 하트 고침 ${fmt(l.up)}장` : ''}</li>`).join('')}</ul></section>` : ''}`;
    $('#cd').onclick = chooseDir; $('#cf').onclick = () => $('#files').click(); if ($('#again')) $('#again').onclick = fromDir; if ($('#cl')) $('#cl').onclick = clean; if ($('#stop')) $('#stop').onclick = () => { I.job.stop = true; };
  },
  stat(p) {
    const g = new Map(); live().filter(i => i.h).forEach(i => { if (!g.has(i.f)) g.set(i.f, []); g.get(i.f).push(i); }); const mid = a => { a.sort((x, y) => x - y); return a[a.length >> 1] || 0; };
    const r = [...g].map(([f, l]) => ({ f, b: l[0].b, n: l.length, d: mid(l.map(perDay)), h: mid(l.map(i => i.h)), top: [...l].sort((a, b) => perDay(b) - perDay(a))[0] })).filter(x => x.n >= 3).sort((a, b) => b.d - a.d), mx = r[0]?.d || 1;
    p.innerHTML = `<h1>분야별 인기</h1><p class="lead">하루에 하트를 얼마나 받았는지로 줄을 세웠습니다. 각 분야의 가운데 그림이 기준입니다. 인기 그림만 모은 서랍이라, 분야 전체의 평균보다 높게 나옵니다.</p><div class="stats">${r.map(x => `<button data-b="${esc(x.b)}" data-f="${esc(x.f)}"><img alt="" data-th="${x.top.id}"><span class="sn"><b>${esc(x.f)}</b><small>${esc(x.b)}, ${x.n}장</small></span><span class="sb"><i style="width:${Math.max(1, Math.sqrt(x.d / mx) * 100)}%"></i></span><span class="sv"><b>${fmt(Math.round(x.d))}</b><small>하루 하트</small></span></button>`).join('') || '<p>그림을 넣으면 여기에 순위가 나옵니다.</p>'}</div>`;
    $$('[data-th]', p).forEach(m => thumb(S.items.get(m.dataset.th)).then(u => { if (u) m.src = u; }));
  },
  set(p) {
    p.innerHTML = `<h1>설정</h1><section><h2>구글드라이브</h2><p id="qt">${D.linked() ? '연결되어 있습니다. 그림은 내 드라이브의 「핀 서랍」 폴더에 있습니다.' : '연결되지 않았습니다.'}</p><div class="acts"><button class="btn" id="sre">${D.linked() ? '다시 연결' : '연결하기'}</button>${D.linked() ? '<button class="btn" id="soff">이 기기에서 연결 끊기</button>' : ''}</div></section>
    <section><h2>비번</h2><p>비번은 앱 화면을 가려 주는 잠금입니다. 그림 자체는 내 구글 계정으로만 열립니다.</p><label>화면을 떠난 뒤 다시 잠그기 <select id="idle">${[[0, '바로'], [1, '1분'], [5, '5분'], [30, '30분']].map(o => `<option value="${o[0]}"${ui.idle === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label><div class="acts"><button class="btn" id="spin">비번 바꾸기</button><button class="btn" id="slock">지금 잠그기</button></div></section>
    <section><h2>화면</h2><label>밝기 <select id="sth">${[['', '기기 설정대로'], ['light', '밝게'], ['dark', '어둡게']].map(o => `<option value="${o[0]}"${ui.theme === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label></section>
    <section><h2>앱처럼 쓰기</h2><p>PC는 주소창 오른쪽의 설치 단추, 갤럭시는 크롬 메뉴의 「홈 화면에 추가」, 아이폰과 아이패드는 공유 단추의 「홈 화면에 추가」를 누르세요.</p></section><p class="mute">핀 서랍 1.3.0. 모은 그림은 다른 사람의 작품이니 참고용으로만 보세요.</p>`;
    $('#sre').onclick = () => $('#sync').onclick().then(() => PAGES.set(p)); if ($('#soff')) $('#soff').onclick = async () => { if (!await ask('연결을 끊을까요?', '이 기기에 저장된 목록과 미리보기도 함께 지웁니다. 구글드라이브의 그림은 그대로 있습니다.', '연결 끊기')) return; try { await D.disconnect(); } catch { return toast('아직 올리지 못한 변경이 있습니다. 다시 연결한 뒤 끊어 주세요.'); } sessionStorage.clear(); S.wipe(); location.reload(); };
    $('#idle').onchange = e => { ui.idle = +e.target.value; keep(); }; $('#sth').onchange = e => { ui.theme = e.target.value; keep(); theme(); }; $('#spin').onclick = () => showGate('new'); $('#slock').onclick = lock;
    if (D.ready()) D.quota().then(q => { const s = q.storageQuota, mine = live().reduce((a, i) => a + (i.s || 0), 0); if ($('#qt')) $('#qt').textContent = `연결되어 있습니다. 이 서랍은 ${fmt(Math.round(mine / 1048576))}MB를 씁니다.` + (s.limit ? ` 드라이브 전체는 ${(s.usage / 2 ** 30).toFixed(1)}GB / ${fmt(Math.round(s.limit / 2 ** 30))}GB입니다.` : ''); }).catch(() => {});
  },
  fields(p) { p.innerHTML = `<h1>분야</h1><div class="menu flat">${treeHtml()}</div>`; $$('.grp > .row', p).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); if (v.open === b.dataset.b) go({ b: b.dataset.b }); else { v.open = b.dataset.b; PAGES.fields(p); } })); },
  more(p) { p.innerHTML = `<h1>더보기</h1><div class="menu flat">${side('new', IC.new, '최근에 넣은 그림', '')}${side('stat', IC.stat, '분야별 인기', '')}${side('trash', IC.trash, '휴지통', [...S.items.values()].filter(i => i.del && !i.gone).length)}${side('set', IC.gear, '설정', '')}</div>`; },
};
addEventListener('dragover', e => { if (unlocked && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('dropping'); } }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
addEventListener('drop', async e => { if (!unlocked) return; e.preventDefault(); document.body.classList.remove('dropping'); const hs = canDir ? await Promise.all([...e.dataTransfer.items].filter(i => i.kind === 'file').map(i => i.getAsFileSystemHandle())) : [], ds = hs.filter(h => h?.kind === 'directory'); if (ds.length) { const all = { files: [], csv: null, top: ds[0].name }; for (const h of ds) { const s = await I.scanHandle(h); if (ds.length > 1) s.files.forEach(f => f.path.unshift(h.name)); all.files.push(...s.files); all.csv ||= s.csv; } begin(all); } else begin(await I.scanList(canDir ? await Promise.all(hs.map(h => h.getFile())) : [...e.dataTransfer.files])); });
addEventListener('paste', async e => { if (!unlocked || e.target.matches('input,textarea')) return; const l = [...e.clipboardData.files].filter(f => /^image\//.test(f.type)); if (l.length) begin(await I.scanList(l.map((f, k) => new File([f], `붙여넣은 그림 ${day(Date.now())} ${Date.now() % 1e5}${k || ''}.${f.type.split('/')[1]}`, { type: f.type })))); });
addEventListener('beforeunload', e => { if (I.job.on) e.preventDefault(); });

S.onChange(w => { if (!unlocked) return; if (w === 'items') { drawSide(); if (v.page === 'grid') { const y = $('#scroll').scrollTop; drawPage(); $('#scroll').scrollTop = y; } } });
['pointerdown', 'keydown'].forEach(t => addEventListener(t, e => { if (unlocked && !e.target.closest?.('#sync,#sre')) D.silent(); }, { capture: true, passive: true }));
theme();
N.onDone(r => {
  if (!unlocked) return; drawSync(); if (r.same) return toast(`이미 있는 그림입니다. ${r.it.f}, ${r.it.n}`); if (r.link) return toast('핀 주소를 적어 두었습니다. PC 크롬에서 핀 서랍을 열면 그림까지 담깁니다.');
  if (r.fail) return toast('그림 한 장을 읽지 못했습니다.'); if (r.it) toast(`${r.it.f} 분야에 넣었습니다: ${r.it.n}`, '바꾸기', () => askMove([r.it]));
});
try { await S.open(); N.start(); D.start(); showGate(!D.linked() ? 'connect' : L.has() ? 'enter' : 'new'); if (!D.linked() && D.ready()) { /* 같은 탭에서 새로고침한 경우 */ } }
catch (e) { console.error(e); $('#gate').innerHTML = '<div class="gatebox"><h1>열지 못했습니다</h1><p>브라우저의 시크릿 모드나 저장 공간 제한 때문일 수 있습니다. 일반 창에서 다시 열어 주세요.</p></div>'; }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
