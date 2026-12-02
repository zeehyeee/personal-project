// 바다네 곳간 v2: 하단 탭(곳간·리포트·추이·자산) + 한 단계 아래 화면(그 달 상세·설정). 체육관과 같은 구조.
// 휴대폰에 마지막으로 불러온 데이터를 저장해 두고 바로 그린 뒤, 뒤에서 시트를 다시 읽는다.
import { loadAll, saveMemo, saveSpotDesc, parseHouse, parseMemos, parseSettings } from './sheet.js';
import { indexMonths, allMonths, fromYm, ym } from './flow.js';
import { demoHouse, DEMO_MEMOS, DEMO_SETTINGS } from './demo.js';
import { renderHome } from './views/home.js';
import { renderItems } from './views/items.js';
import { renderCheck, whatIfResult } from './views/check.js';
import { renderSettings } from './views/settings.js';
import { fullSummary } from './insights.js';
import { ICONS, setWhoOrder } from './ui.js';
import { esc } from './fmt.js';

const URL_KEY = 'gotgan2:url';
const OLD_KEY = 'gotgan2:old';
const CACHE_KEY = 'gotgan2:cache';
const TABS = [['home', '홈', ICONS.home], ['items', '상세', ICONS.assets], ['check', '점검', ICONS.check]];
const root = document.getElementById('app');

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 저장 못 해도 화면은 그린다 */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* 무시 */ } },
};
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// 처음 받은 링크의 #wh=…(시트 주소)·old=…(기존 곳간 주소)를 휴대폰에만 저장한다. 코드에는 어느 주소도 넣지 않는다
const hashParams = new URLSearchParams(location.hash.slice(1));
if (hashParams.get('wh') || hashParams.get('old')) {
  if (hashParams.get('wh')) store.set(URL_KEY, hashParams.get('wh'));
  if (hashParams.get('old')) store.set(OLD_KEY, hashParams.get('old'));
  history.replaceState(null, '', location.pathname + location.search);
}

const state = {
  url: store.get(URL_KEY) || '',
  oldUrl: store.get(OLD_KEY) || '',
  data: null,
  model: null,
  k: null, // 고른 달 (달력·상세·리포트·자산이 함께 쓴다)
  trendRange: '1y',
  reveal: {}, // 홈 카드 숫자 보이기 (기본은 가림)
  whatIf: { inc: 0, r: 0, bonus: null, own: { inc: false, r: false }, text: { inc: '', r: '' } }, // 만약에 계산기 (점검 탭)
  editing: null,
  saving: {},
  sync: { loading: false, loadedAt: null, error: null },
};

// 주소(#) = 화면. 탭: #items(상세, #month/2026-11 로 그 달) · #check / 한 단계 아래: #settings
function route() {
  const [name, arg] = location.hash.slice(1).split('/');
  const k = arg ? (([y, m]) => (y && m ? ym(y, m) : null))(arg.split('-').map(Number)) : null;
  if (name === 'month') return { name: 'items', sub: false, k };
  if (name === 'settings') return { name, sub: true };
  return { name: ['items', 'check'].includes(name) ? name : 'home', sub: false };
}
const monthHash = (k, page = 'month') => { const { year, month } = fromYm(k); return `#${page}/${year}-${month}`; };
let depth = 0; // 앱 안에서 들어간 깊이 (뒤로 가기를 history.back 으로 할지)
function go(hash, { replace = false } = {}) {
  if (replace) { history.replaceState(null, '', hash || location.pathname); render(); return; }
  depth += 1;
  location.hash = hash;
}

function demoData() {
  return { entries: parseHouse(demoHouse()), memos: parseMemos(DEMO_MEMOS), settings: parseSettings(DEMO_SETTINGS), loanRates: [{ start: '2025-08', end: null, rate: 3.9 }] };
}

function setData(data, { keep = false } = {}) {
  state.data = data;
  state.model = { ...data, months: indexMonths(data.entries) };
  setWhoOrder(data.entries.map((e) => e.who));
  const ks = allMonths(state.model.months);
  if (!ks.length) { state.k = null; return; }
  if (!keep || state.k == null || !ks.includes(state.k)) state.k = ks.at(-1);
}

let toastTimer;
function toast(msg) {
  const el = root.querySelector('.toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

function statusLine(r) {
  const s = state.sync;
  if (r.name === 'settings') return '';
  if (!state.url) return '<div class="status"><span>🐿️ 예시 데이터로 보는 중이에요</span><button data-action="settings">시트 연결</button></div>';
  if (s.error) return `<div class="status err"><span>시트를 못 불러왔어요${s.loadedAt ? ` · 마지막 ${s.loadedAt}` : ''}</span><button data-action="reload">다시</button></div>`;
  return '';
}

function render() {
  const r = route();
  const active = document.activeElement?.closest?.('form[data-memo]')?.dataset.memo;
  const openFolds = [...root.querySelectorAll('details[open] > summary h2')].map((h) => h.textContent);
  if (r.k != null && state.model?.months.has(r.k)) state.k = r.k;
  let body;
  if (r.name === 'settings') body = renderSettings(state);
  else if (!state.model || state.k == null) {
    const msg = state.sync.error ? `시트를 못 불러왔어요<br><small>${esc(state.sync.error)}</small>` : state.model ? '시트에 아직 기록이 없어요' : '곳간 여는 중…';
    body = `<div class="boot"><span class="boot-pet">🐿️</span><span>${msg}</span>${state.sync.error ? '<button class="chip" data-action="settings">주소 확인</button>' : ''}</div>`;
  }
  else if (r.name === 'items') body = renderItems(state);
  else if (r.name === 'check') body = renderCheck(state);
  else body = renderHome(state);

  const ks = state.model ? allMonths(state.model.months) : [];
  const header = r.sub
    ? `<header class="header sub"><button class="icon-btn" data-action="back" aria-label="뒤로">${ICONS.back}</button>
        <h1>설정</h1></header>`
    : `<header class="header"><h1><b>바다네</b> 곳간</h1><button class="icon-btn" data-action="settings" aria-label="설정">${ICONS.gear}</button></header>`;
  root.innerHTML = `${header}
    <main class="${r.sub ? 'sub' : ''}">${statusLine(r)}${body}</main>
    ${r.sub ? '' : `<nav class="tabbar"><div class="tabbar-inner" role="tablist">${TABS.map(([id, name, icon]) => `<button class="tab" role="tab" data-action="tab" data-tab="${id}" aria-selected="${r.name === id}"><span>${icon}</span>${name}</button>`).join('')}</div></nav>`}
    <div class="toast" role="status"></div>`;
  for (const d of root.querySelectorAll('details')) if (openFolds.includes(d.querySelector('summary h2')?.textContent)) d.open = true;
  if (active) root.querySelector(`form[data-memo="${CSS.escape(active)}"] input`)?.focus();
  // 달 고르기 줄: 고른 달이 보이게
  const chip = root.querySelector('.month-strip [aria-pressed="true"]');
  if (chip) chip.parentElement.scrollLeft = chip.offsetLeft - chip.parentElement.clientWidth / 2 + chip.clientWidth / 2;
}

async function reload() {
  if (!state.url) return;
  state.sync = { ...state.sync, loading: true, error: null };
  try {
    const data = await loadAll(state.url);
    const at = hhmm(new Date());
    store.set(CACHE_KEY, JSON.stringify({ url: state.url, data, loadedAt: at }));
    state.sync = { loading: false, loadedAt: at, error: null };
    setData(data, { keep: true });
  } catch (err) {
    state.sync = { ...state.sync, loading: false, error: err.message || String(err) };
  }
  if (!state.editing) render();
}

async function writeMemo(id, value) {
  const bar = id.indexOf('|');
  const [year, month] = id.slice(0, bar).split('-').map(Number);
  const key = id.slice(bar + 1);
  const hadMemo = !!state.data?.memos?.[id]; // 시트 Memos 탭에 이미 있던 것 (화면용으로 바꾸기 전)
  if (value) state.model.memos[id] = value; else delete state.model.memos[id];
  if (!state.url) { render(); toast('예시 데이터라 이 화면에서만 바뀌어요'); return; }
  state.saving[id] = { status: 'saving', value };
  render();
  // 쓴 돈 사유(out:세부)는 시트 '스팟 설명' 칸에 쓴다. 그 칸이 보이게 Memos 탭의 옛 사유는 지운다.
  // 스크립트가 아직 setSpotDesc 를 모르면(예전 배포) Memos 탭에 저장한다
  if (key.startsWith('out:')) {
    const sub = key.slice(4);
    const acc = state.model.months.get(ym(year, month)) ? [...state.model.months.get(ym(year, month)).values()].find((a) => a.sub === sub) : null;
    if (acc) {
      try {
        const entries = await saveSpotDesc(state.url, { year, month, subcat: sub, who: acc.who, desc: value });
        const memos = hadMemo ? await saveMemo(state.url, { year, month, key, memo: '' }) : { ...state.data.memos };
        delete memos[id];
        state.data = { ...state.data, entries, memos };
        setData(state.data, { keep: true });
        store.set(CACHE_KEY, JSON.stringify({ url: state.url, data: state.data, loadedAt: state.sync.loadedAt }));
        state.saving[id] = { status: 'ok', value };
        setTimeout(() => { if (state.saving[id]?.status === 'ok') { delete state.saving[id]; render(); } }, 3000);
        render();
        return;
      } catch { /* 아래 Memos 저장으로 */ }
    }
  }
  try {
    const memos = await saveMemo(state.url, { year, month, key, memo: value });
    state.model.memos = memos;
    state.data.memos = memos;
    store.set(CACHE_KEY, JSON.stringify({ url: state.url, data: state.data, loadedAt: state.sync.loadedAt }));
    state.saving[id] = { status: 'ok', value };
    setTimeout(() => { if (state.saving[id]?.status === 'ok') { delete state.saving[id]; render(); } }, 3000);
  } catch {
    state.saving[id] = { status: 'err', value };
  }
  render();
}

async function copy(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    // 복사가 막힌 환경: 펼쳐서 직접 고를 수 있게
    const pre = root.querySelector('details.peek');
    if (pre) pre.open = true;
    toast('복사가 안 돼요. 펼친 내용을 길게 눌러 복사해 주세요');
  }
}

root.addEventListener('click', (e) => {
  const col = e.target.closest('.chart .col');
  if (col?.classList.contains('tipbar')) {
    // 달마다 막대: 누른 것 하나의 숫자만 (다시 누르면 숨김)
    const svg = col.closest('svg');
    const t = svg.querySelector(`.tip[data-tip-id="${col.dataset.tip}"]`);
    const was = t?.classList.contains('on');
    svg.querySelectorAll('.tip.on').forEach((x) => x.classList.remove('on'));
    if (t && !was) t.classList.add('on');
    return;
  }
  if (col?.classList.contains('tipcol')) {
    // 계좌 그래프: 다른 달로 넘어가지 않고 그 막대 금액만 보여준다
    col.parentElement.querySelectorAll('.tipcol.on').forEach((c) => c.classList.remove('on'));
    col.classList.add('on');
    return;
  }
  if (col) { go(monthHash(Number(col.dataset.k))); return; }
  if (e.target.closest('.yd')) return; // 홈 올해 카드의 펼치기: 카드 가리기와 따로
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const a = el.dataset.action;
  const ks = state.model ? allMonths(state.model.months) : [];
  if (a === 'tab') {
    state.editing = null;
    const id = el.dataset.tab;
    go(id === 'home' ? '#' : `#${id}`, { replace: true });
    scrollTo(0, 0);
  } else if (a === 'open-month') { state.k = Number(el.dataset.k); state.editing = null; go(monthHash(state.k), { replace: !route().sub }); scrollTo(0, 0); }
  else if (a === 'pick-month') { state.k = Number(el.dataset.k); state.editing = null; go(monthHash(state.k), { replace: true }); }
  else if (a === 'month') {
    const i = ks.indexOf(state.k) + Number(el.dataset.d);
    if (ks[i] == null) return;
    state.k = ks[i];
    state.editing = null;
    render();
  } else if (a === 'back') {
    state.editing = null;
    if (depth > 0) { depth -= 1; history.back(); } else go('#', { replace: true });
  } else if (a === 'settings') go('#settings');
  else if (a === 'range') { state.trendRange = el.dataset.range; render(); }
  else if (a === 'asset-view') { state.assetView = el.dataset.view; render(); }
  else if (a === 'paste-url') {
    navigator.clipboard?.readText?.().then((t) => { if (!connect(t)) toast('복사한 내용에 시트 주소가 없어요'); })
      .catch(() => toast('붙여넣기가 막혀 있어요. 아래 칸에 길게 눌러 붙여넣어 주세요'));
  }
  else if (a === 'reveal') { state.reveal[el.dataset.card] = !state.reveal[el.dataset.card]; render(); }
  else if (a === 'wi') { const w = state.whatIf; w.own[el.dataset.key] = false; w[el.dataset.key] = Number(el.dataset.v); render(); }
  else if (a === 'wi-own') { state.whatIf.own[el.dataset.key] = true; render(); root.querySelector(`[data-wi="${el.dataset.key}"]`)?.focus(); }
  else if (a === 'copy-summary') copy(fullSummary(state.model, state.k), '요약을 복사했어요. 코칭 대화에 붙여넣어 보세요');
  else if (a === 'edit') {
    state.editing = el.dataset.key;
    render();
    root.querySelector(`form[data-memo="${CSS.escape(el.dataset.key)}"] input`)?.focus();
  } else if (a === 'cancel-edit') { state.editing = null; render(); }
  else if (a === 'chip') {
    const input = el.closest('form')?.querySelector('input');
    if (input) { input.value = el.dataset.text; input.focus(); }
  } else if (a === 'retry-memo') { const s = state.saving[el.dataset.key]; if (s) writeMemo(el.dataset.key, s.value); }
  else if (a === 'reload') { toast('시트에서 불러오는 중…'); reload().then(() => toast(state.sync.error ? '불러오지 못했어요' : `불러왔어요 ${state.sync.loadedAt}`)); }
  else if (a === 'disconnect') {
    if (!confirm('이 기기에서 시트 연결을 끊을까요? 시트 데이터는 그대로예요')) return;
    store.del(URL_KEY); store.del(CACHE_KEY);
    state.url = '';
    state.sync = { loading: false, loadedAt: null, error: null };
    setData(demoData());
    render();
  }
});

// 만약에 직접 입력: 결과만 다시 그려 입력 칸의 포커스를 지킨다
root.addEventListener('input', (e) => {
  const key = e.target.dataset?.wi;
  if (!key) return;
  const n = parseFloat(e.target.value.replace(/[^0-9.\-]/g, '')) || 0;
  state.whatIf.text[key] = e.target.value;
  state.whatIf[key] = key === 'inc' ? n * 1e4 : n / 100;
  const out = root.querySelector('#wi-out');
  if (out) out.innerHTML = whatIfResult(state);
});

// 연결: 웹 앱 주소 그대로, 또는 공유받은 연결 링크(…/gotgan/#wh=…&old=…)에서 꺼낸다.
// 홈 화면 앱은 사파리와 저장 공간이 따로라, 그 앱 안에서 한 번 붙여넣어야 한다
function connect(text) {
  let url = String(text || '').trim();
  let old = '';
  const hash = url.indexOf('#');
  if (/[#&?]wh=/.test(url)) {
    const params = new URLSearchParams(url.slice(hash >= 0 ? hash + 1 : url.indexOf('?') + 1));
    url = params.get('wh') || '';
    old = params.get('old') || '';
  }
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) return false;
  state.url = url;
  store.set(URL_KEY, url);
  if (old) { state.oldUrl = old; store.set(OLD_KEY, old); }
  state.model = null;
  go('#', { replace: true });
  reload();
  return true;
}

root.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.id === 'url-form') {
    if (!connect(form.url.value)) alert('구글 Apps Script 웹 앱 주소(https://script.google.com/…/exec)나 연결 링크(…#wh=…)를 넣어 주세요');
    return;
  }
  if (form.dataset.memo) {
    const { year, month } = fromYm(state.k);
    const key = form.dataset.memo;
    state.editing = null;
    writeMemo(`${year}-${month}|${key}`, form.memo.value.trim());
  }
});

addEventListener('hashchange', () => { state.editing = null; render(); });
document.addEventListener('visibilitychange', () => {
  // 앱을 떠나면 홈 숫자를 다시 가린다
  if (document.visibilityState === 'hidden') { state.reveal = {}; render(); }
  if (document.visibilityState === 'visible' && state.url && !state.editing && !state.sync.loading) reload();
});

// 시작: 저장해 둔 데이터로 바로 그리고, 뒤에서 시트를 다시 읽는다
(function start() {
  let cached = null;
  try { cached = JSON.parse(store.get(CACHE_KEY) || 'null'); } catch { /* 무시 */ }
  if (state.url && cached?.url === state.url && cached.data) {
    setData(cached.data);
    state.sync.loadedAt = cached.loadedAt;
  } else if (!state.url) {
    setData(demoData());
  }
  render();
  reload();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
