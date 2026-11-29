// 상세(탭): 가용자산 · 장기자산 · 부채 · 따로 보는 통장(여행). 계좌를 펼치면 그 계좌 12개월 추이
import { monthFlow, allMonths, fromYm, CAT_COLOR, CAT_NAME } from '../flow.js';
import { emergency } from '../insights.js';
import { won, signed, pct, esc } from '../fmt.js';
import { stackBars } from '../chart.js';
import { ICONS } from '../ui.js';

const ICON = { save: '🏦', stock: '📈', pension: '🧺', house: '🏠', loan: '🏛️' };
const ORDER = ['save', 'stock', 'pension', 'house'];

function history(months, key, k) {
  return allMonths(months).filter((x) => x <= k).slice(-12)
    .map((x) => ({ k: x, ...fromYm(x), acc: months.get(x).get(key) }))
    .filter((h) => h.acc);
}

function accountRow(state, a, f) {
  const { months } = state.model;
  const h = history(months, a.key, f.k);
  const ret = a.principal > 0 && (a.cat === 'stock' || a.cat === 'pension') ? (a.bal - a.principal) / a.principal : null;
  const yearDep = allMonths(months).filter((x) => Math.floor(x / 12) === f.year && x <= f.k).reduce((s, x) => s + (months.get(x).get(a.key)?.dep || 0), 0);
  const chart = h.length > 1 ? stackBars(h.map((x) => ({ k: x.k, year: x.year, month: x.month })), (x) => [[months.get(x.k).get(a.key).bal, CAT_COLOR[a.cat]]], { selectedK: f.k }) : '';
  return `<details class="acc">
    <summary><span class="acc-ic" style="--c:${CAT_COLOR[a.cat]}">${ICON[a.cat]}</span>
      <span class="name">${esc(a.sub)}${a.who !== 'with' ? `<span class="who">${esc(a.who)}</span>` : ''}<small>${CAT_NAME[a.cat]}${ret != null ? ` · 수익률 <span class="${ret >= 0 ? 'up' : 'down'}">${ret >= 0 ? '+' : ''}${(ret * 100).toFixed(1)}%</span>` : ''}</small></span>
      <span class="amt">${won(a.bal)}${a.delta ? `<small class="${a.delta > 0 ? 'up' : 'down'}">${signed(a.delta)}</small>` : ''}</span></summary>
    <div class="acc-body">${chart}
      <ul class="rows">
        <li><span class="name">이번 달 넣은 돈</span><span class="amt">${won(a.dep)}</span></li>
        <li><span class="name">${f.year}년 넣은 돈</span><span class="amt">${won(yearDep)}</span></li>
        ${a.principal ? `<li><span class="name">원금</span><span class="amt">${won(a.principal)}</span></li>` : ''}
        ${a.spent ? `<li><span class="name">이번 달 꺼내 쓴 돈</span><span class="amt down">${signed(-a.spent)}</span></li>` : ''}
      </ul></div></details>`;
}

function group(state, f, g, title, desc) {
  const list = f.accounts.filter((a) => a.group === g).sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat) || b.bal - a.bal);
  if (!list.length) return '';
  const sum = list.reduce((s, a) => s + a.bal, 0);
  const em = g === 'liquid' ? emergency(f, state.model.settings) : null;
  return `<div class="grp-head"><b>${title}</b><span class="muted">${desc}</span><span class="grp-sum">${won(sum)}</span></div>
    <section class="card list-card">${list.map((a) => accountRow(state, a, f)).join('')}
    ${em?.months != null ? `<p class="list-note">🛟 비상금은 필수 고정지출 ${won(em.fixed)} 기준 <b>${em.months.toFixed(1)}개월치</b>예요</p>` : ''}</section>`;
}

export function renderItems(state) {
  const { months, settings } = state.model;
  const ks = allMonths(months);
  const f = monthFlow(months, state.k);
  const { year, month } = fromYm(state.k);
  const loan = f.accounts.filter((a) => a.cat === 'loan');
  const total = settings.totalLoan;
  const yearSide = allMonths(months).filter((x) => Math.floor(x / 12) === f.year && x <= f.k).map((x) => monthFlow(months, x));
  return `
    <div class="nav"><button class="icon-btn" data-action="month" data-d="-1" ${state.k <= ks[0] ? 'disabled' : ''} aria-label="이전 달">${ICONS.prev}</button>
      <b>${year}년 ${month}월 기준</b>
      <button class="icon-btn" data-action="month" data-d="1" ${state.k >= ks.at(-1) ? 'disabled' : ''} aria-label="다음 달">${ICONS.next}</button></div>
    <section class="card">
      <div class="label">순자산</div><div class="big">${won(f.netWorth)}</div>
      <div class="sub-line">가용자산 <b>${won(f.liquid.bal)}</b> + 장기자산 <b>${won(f.locked.bal)}</b></div>
    </section>
    ${group(state, f, 'liquid', '가용자산', '필요하면 꺼낼 수 있는 돈')}
    ${group(state, f, 'locked', '장기자산', '오래 묶어 두고 키우는 돈')}
    ${loan.length ? `<div class="grp-head"><b>부채</b><span class="muted">순자산에서 빼지 않아요</span><span class="grp-sum down">${won(f.loanBal)}</span></div>
      <section class="card list-card">${loan.map((a) => `<div class="acc-static"><span class="acc-ic" style="--c:var(--c-loan)">${ICON.loan}</span>
        <span class="name">${esc(a.sub)}<small>${total ? `갚은 원금 ${won(total - a.bal)} · ${((total - a.bal) / total * 100).toFixed(1)}%` : '대출'}</small></span>
        <span class="amt">${won(a.bal)}${a.repaid ? `<small class="up">이번 달 ${won(a.repaid)} 갚음</small>` : ''}</span></div>`).join('')}
        <p class="list-note">순자산에는 집값 대신 주택 지불금(첫 납입 + 갚은 원금)만 넣어서, 대출을 따로 빼지 않아요</p></section>` : ''}
    ${f.side.length ? `<div class="grp-head"><b>따로 보는 통장</b><span class="muted">모은 돈·순자산에 넣지 않아요</span><span class="grp-sum">${won(f.sideBal)}</span></div>
      <section class="card list-card">${f.side.map((a) => `<div class="acc-static"><span class="acc-ic" style="--c:var(--plan)">✈️</span>
        <span class="name">${esc(a.sub)}<small>이번 달 +${won(a.dep)}${a.spent ? ` · 쓴 돈 ${won(a.spent)}` : ''}</small></span>
        <span class="amt">${won(a.bal)}<small>${f.year}년 쓴 돈 ${won(yearSide.reduce((s, x) => s + (x.side.find((y) => y.key === a.key)?.spent || 0), 0))}</small></span></div>`).join('')}</section>` : ''}
    <p class="foot">비율: 가용자산 ${pct(f.liquid.bal, f.netWorth || 1)}% · 장기자산 ${pct(f.locked.bal, f.netWorth || 1)}%</p>`;
}
