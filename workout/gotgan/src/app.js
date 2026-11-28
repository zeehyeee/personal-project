// 바다네 곳간 v2: 시트를 읽어 이번 달 리포트·한 해 흐름·자산을 보여준다.
// 휴대폰에 마지막으로 불러온 데이터를 저장해 두고 바로 그린 뒤, 뒤에서 시트를 다시 읽는다.
import { loadAll, saveMemo, parseHouse, parseMemos, parseSettings } from './sheet.js';
import { indexMonths, allMonths, fromYm, ym } from './flow.js';
import { demoHouse, DEMO_MEMOS, DEMO_SETTINGS } from './demo.js';
import { renderHome } from './views/home.js';
import { renderYear } from './views/year.js';
import { renderAssets } from './views/assets.js';
import { renderSettings } from './views/settings.js';
import { esc } from './fmt.js';

const URL_KEY = 'gotgan2:url';
const CACHE_KEY = 'gotgan2:cache';
const TABS = [['home', '이번 달'], ['year', '흐름'], ['assets', '자산']];
const root = document.getElementById('app');

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 저장 못 해도 화면은 그린다 */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* 무시 */ } },
};
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// 처음 받은 링크의 #wh=… 로 시트 주소를 넘겨받는다 (주소창 # 뒤는 서버로 가지 않는다)
// 기존 곳간 주소(#old=…)도 같이 받아 설정의 '기록 입력' 바로가기로 쓴다. 코드에는 어느 주소도 넣지 않는다
const OLD_KEY = 'gotgan2:old';
const hashParams = new URLSearchParams(location.hash.slice(1));
if (hashParams.get('wh') || hashParams.get('old')) {
  if (hashParams.get('wh')) store.set(URL_KEY, hashParams.get('wh'));
  if (hashParams.get('old')) store.set(OLD_KEY, hashParams.get('old'));
  history.replaceState(null, '', location.pathname + location.search);
}

const state = {
  url: store.get(URL_KEY) || '',
  oldUrl: store.get(OLD_KEY) || '',
  tab: 'home',
  data: null,
  model: null,
  k: null,
  year: null,
  editing: null,
  saving: {},
  sync: { loading: false, loadedAt: null, error: null },
};

function demoData() {
  return { entries: parseHouse(demoHouse()), memos: parseMemos(DEMO_MEMOS), settings: parseSettings(DEMO_SETTINGS), loanRates: [{ start: '2025-08', end: null, rate: 3.9 }] };
}

function setData(data, { keepMonth = false } = {}) {
  state.data = data;
  state.model = { ...data, months: indexMonths(data.entries) };
  const ks = allMonths(state.model.months);
  if (!ks.length) { state.k = null; return; }
  if (!keepMonth || state.k == null || !ks.includes(state.k)) state.k = ks.at(-1);
  if (state.year == null || !keepMonth) state.year = fromYm(state.k).year;
}

function syncLine() {
  const s = state.sync;
  if (!state.url) return '<div class="sync demo"><i></i>예시 데이터 · 설정에서 시트를 연결하세요</div>';
  if (s.loading) return '<div class="sync busy"><i></i>시트에서 불러오는 중…</div>';
  if (s.error) return `<div class="sync err"><i></i>시트를 못 불러왔어요${s.loadedAt ? ` · 마지막 ${s.loadedAt}` : ''}</div>`;
  return `<div class="sync"><i></i>시트에서 불러옴 ${s.loadedAt || ''}</div>`;
}

function render() {
  const active = document.activeElement;
  const focusMemo = active?.closest?.('form[data-memo]') ? active.closest('form[data-memo]').dataset.memo : null;
  let body;
  if (state.tab === 'settings') body = renderSettings(state);
  else if (!state.model || state.k == null) {
    const msg = state.sync.error ? `시트를 못 불러왔어요<br>${esc(state.sync.error)}` : state.model ? '시트에 아직 기록이 없어요' : '시트에서 불러오는 중…';
    const retry = state.sync.error ? '<div style="display:flex;gap:8px;margin-top:8px"><button class="chip" data-action="reload">다시 시도</button><button class="chip" data-action="settings">주소 확인</button></div>' : '';
    body = `<div class="boot"><span class="boot-icon">🐿️</span><span style="text-align:center">${msg}</span>${retry}</div>`;
  }
  else if (state.tab === 'year') body = renderYear(state);
  else if (state.tab === 'assets') body = renderAssets(state);
  else body = renderHome(state);
  root.innerHTML = `<header class="top">
      <div class="top-row">
        <div class="brand"><b>바다네</b> 곳간<small>v2</small></div>
        <button class="icon-btn" data-action="${state.tab === 'settings' ? 'close-settings' : 'settings'}" aria-label="${state.tab === 'settings' ? '닫기' : '설정'}">
          ${state.tab === 'settings' ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
            : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'}
        </button>
      </div>
      ${state.tab === 'settings' ? '' : `<nav class="tabs">${TABS.map(([id, name]) => `<button class="tab${state.tab === id ? ' on' : ''}" data-action="tab" data-tab="${id}">${name}</button>`).join('')}</nav>`}
      ${syncLine()}
    </header>
    <main>${body}</main>`;
  if (focusMemo) root.querySelector(`form[data-memo="${CSS.escape(focusMemo)}"] input`)?.focus();
}

async function reload() {
  if (!state.url) return;
  state.sync = { ...state.sync, loading: true, error: null };
  render();
  try {
    const data = await loadAll(state.url);
    const at = hhmm(new Date());
    store.set(CACHE_KEY, JSON.stringify({ url: state.url, data, loadedAt: at }));
    state.sync = { loading: false, loadedAt: at, error: null };
    setData(data, { keepMonth: true });
  } catch (err) {
    state.sync = { ...state.sync, loading: false, error: err.message || String(err) };
  }
  render();
}

async function writeMemo(id, value) {
  const [ymPart, key] = [id.slice(0, id.indexOf('|')), id.slice(id.indexOf('|') + 1)];
  const [year, month] = ymPart.split('-').map(Number);
  if (value) state.model.memos[id] = value; else delete state.model.memos[id];
  if (!state.url) { render(); return; } // 예시 데이터: 이 화면에서만
  state.saving[id] = { status: 'saving', value };
  render();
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

root.addEventListener('click', (e) => {
  const col = e.target.closest('.chart .col');
  if (col) {
    const k = ym(state.year, Number(col.dataset.month));
    if (state.model.months.has(k)) { state.k = k; state.tab = 'home'; render(); scrollTo(0, 0); }
    return;
  }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  if (a === 'tab') { state.tab = el.dataset.tab; state.editing = null; if (state.tab === 'year' && state.k != null) state.year = fromYm(state.k).year; render(); scrollTo(0, 0); }
  else if (a === 'settings') { state.prevTab = state.tab; state.tab = 'settings'; render(); scrollTo(0, 0); }
  else if (a === 'close-settings') { state.tab = state.prevTab || 'home'; render(); }
  else if (a === 'month') {
    const ks = allMonths(state.model.months);
    const i = ks.indexOf(state.k) + Number(el.dataset.d);
    if (ks[i] != null) { state.k = ks[i]; state.editing = null; render(); }
  } else if (a === 'year') { state.year += Number(el.dataset.d); render(); }
  else if (a === 'open-month') { state.k = Number(el.dataset.k); state.tab = 'home'; render(); scrollTo(0, 0); }
  else if (a === 'edit') {
    state.editing = el.dataset.key;
    render();
    root.querySelector(`form[data-memo="${CSS.escape(el.dataset.key)}"] input`)?.focus();
  } else if (a === 'cancel-edit') { state.editing = null; render(); }
  else if (a === 'chip') {
    const input = el.closest('form')?.querySelector('input');
    if (input) { input.value = el.dataset.text; input.focus(); }
  } else if (a === 'retry-memo') { const s = state.saving[el.dataset.key]; if (s) writeMemo(el.dataset.key, s.value); }
  else if (a === 'reload') reload();
  else if (a === 'disconnect') {
    if (!confirm('이 기기에서 시트 연결을 끊을까요? 시트 데이터는 그대로예요')) return;
    store.del(URL_KEY); store.del(CACHE_KEY);
    state.url = ''; state.sync = { loading: false, loadedAt: null, error: null };
    setData(demoData()); render();
  }
});

root.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.id === 'url-form') {
    const url = form.url.value.trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) { alert('구글 Apps Script 웹 앱 주소(https://script.google.com/…/exec)를 넣어 주세요'); return; }
    state.url = url;
    store.set(URL_KEY, url);
    state.tab = 'home';
    reload();
    return;
  }
  if (form.dataset.memo) {
    const key = form.dataset.memo;
    const { year, month } = fromYm(state.k);
    state.editing = null;
    writeMemo(`${year}-${month}|${key}`, form.memo.value.trim());
  }
});

document.addEventListener('visibilitychange', () => {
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
