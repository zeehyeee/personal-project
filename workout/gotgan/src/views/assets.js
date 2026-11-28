// 자산: 지금 얼마 있나 → 쓸 수 있는 돈 / 묶인 돈 → 종류별 펼치기(계좌) → 대출
import { monthFlow, allMonths, fromYm, ym, CAT_COLOR, CAT_NAME } from '../flow.js';
import { emergency } from '../insights.js';
import { won, signed, pct, esc } from '../fmt.js';
import { ICONS, fold } from '../ui.js';

const ORDER = ['save', 'stock', 'pension', 'house'];
const at = (s) => { const [y, m] = String(s || '').split('-').map(Number); return y && m ? ym(y, m) : null; };

function accountRows(list) {
  return `<ul class="rows">${list.map((a) => {
    const ret = a.principal > 0 && (a.cat === 'stock' || a.cat === 'pension') ? (a.bal - a.principal) / a.principal : null;
    return `<li><span class="dot" style="background:${CAT_COLOR[a.cat]}"></span>
      <span class="name">${esc(a.sub)}${a.who !== 'with' ? `<span class="who">${esc(a.who)}</span>` : ''}<small>${ret != null ? `원금 ${won(a.principal)} · 수익률 <span class="${ret >= 0 ? 'up' : 'down'}">${ret >= 0 ? '+' : ''}${(ret * 100).toFixed(1)}%</span>` : a.dep ? `이번 달 넣은 돈 ${won(a.dep)}` : ''}</small></span>
      <span class="amt">${won(a.bal)}${a.delta ? `<small class="${a.delta > 0 ? 'up' : 'down'}">${signed(a.delta)}</small>` : ''}</span></li>`;
  }).join('')}</ul>`;
}

function loanCard(state, f) {
  if (f.loanBal == null) return '';
  const { settings, loanRates } = state.model;
  const total = settings.totalLoan || null;
  const paid = total ? total - f.loanBal : null;
  const rate = loanRates.find((r) => at(r.start) != null && at(r.start) <= f.k && (!r.end || at(r.end) >= f.k))?.rate ?? null;
  const end = at(settings.loanEnd);
  const left = end && end > f.k ? `${Math.floor((end - f.k) / 12)}년 ${(end - f.k) % 12}개월` : null;
  return `<section class="card"><div class="card-head"><h2>대출</h2><span>${esc(settings.bank || '')}${rate ? ` · 금리 ${rate}%` : ''}</span></div>
    <div class="label">남은 대출</div><div class="big">${won(f.loanBal)}</div>
    ${total ? `<div class="bar-row"><span>갚은 돈 ${won(paid)} / ${won(total)}</span><b>${(paid / total * 100).toFixed(1)}%</b></div>
      <div class="bar"><i style="width:${Math.max(0.6, pct(paid, total))}%;background:var(--c-house)"></i></div>` : ''}
    <div class="metrics" style="grid-template-columns:1fr 1fr">
      <div><div class="mval">${f.loanRepaid ? won(f.loanRepaid) : '—'}</div><span class="mlabel">이번 달 갚은 원금</span></div>
      <div><div class="mval">${left || '—'}</div><span class="mlabel">남은 기간</span></div>
    </div>
    ${loanRates.length > 1 ? `<div style="margin-top:8px">${fold({ title: '금리 바뀐 기록', inner: true, sum: `${loanRates.length}번` },
      `<ul class="rows">${loanRates.map((r) => `<li><span class="name">${esc(r.start)}${r.end ? ` ~ ${esc(r.end)}` : ' ~'}</span><span class="amt">${r.rate}%</span></li>`).join('')}</ul>`)}</div>` : ''}
  </section>`;
}

export function renderAssets(state) {
  const { months, settings } = state.model;
  const ks = allMonths(months);
  const f = monthFlow(months, state.k);
  const assets = f.accounts.filter((a) => a.cat !== 'loan');
  const byCat = ORDER.map((c) => {
    const list = assets.filter((a) => a.cat === c).sort((a, b) => b.bal - a.bal);
    return { c, list, bal: list.reduce((s, a) => s + a.bal, 0), delta: list.reduce((s, a) => s + (a.delta || 0), 0) };
  }).filter((x) => x.list.length);
  const total = f.netWorth || 1;
  const em = emergency(f, settings);
  const { year, month } = fromYm(state.k);

  const groups = byCat.map((x) => fold({
    inner: true,
    title: `<span class="dot" style="background:${CAT_COLOR[x.c]}"></span>${CAT_NAME[x.c]}<span class="who">${x.c === 'save' || x.c === 'stock' ? '쓸 수 있는' : '묶인'}</span>`,
    sum: `${won(x.bal)}${x.delta ? `<small class="${x.delta > 0 ? 'up' : 'down'}">${signed(x.delta)}</small>` : ''}`,
  }, `${x.c === 'save' && em?.goal ? `<div class="bar-row" style="margin-top:0"><span>🛟 비상금 목표 ${won(em.goal)}</span><b class="${em.bal >= em.goal ? 'done' : ''}">${em.pct}%</b></div>
      <div class="bar" style="margin-bottom:8px"><i class="${em.bal >= em.goal ? 'done' : ''}" style="width:${Math.min(100, em.pct)}%"></i></div>` : ''}${accountRows(x.list)}`)).join('');

  return `
    <div class="nav"><button class="icon-btn" data-action="month" data-d="-1" ${state.k <= ks[0] ? 'disabled' : ''} aria-label="이전 달">${ICONS.prev}</button>
      <b>${year}년 ${month}월 기준</b>
      <button class="icon-btn" data-action="month" data-d="1" ${state.k >= ks.at(-1) ? 'disabled' : ''} aria-label="다음 달">${ICONS.next}</button></div>
    <section class="card">
      <div class="label">모은 돈 전체</div>
      <div class="big">${won(f.netWorth)}</div>
      <div class="sub-line">${f.netChange != null ? `지난달보다 <b class="${f.netChange >= 0 ? 'up' : 'down'}">${signed(f.netChange)}</b>` : '기록 첫 달'}</div>
      <div class="stack">${byCat.map((x) => `<i style="flex:${x.bal};background:${CAT_COLOR[x.c]}"></i>`).join('')}</div>
      <div class="legend" style="margin-top:0">${byCat.map((x) => `<span><i class="lsq" style="background:${CAT_COLOR[x.c]}"></i>${CAT_NAME[x.c]} ${pct(x.bal, total)}%</span>`).join('')}</div>
      <div class="split" style="margin-top:16px">
        <div><div class="k">쓸 수 있는 돈</div><div class="v">${won(f.liquid.bal)}</div><div class="s">현금·주식 · ${pct(f.liquid.bal, total)}%</div></div>
        <div><div class="k">묶인 돈</div><div class="v">${won(f.locked.bal)}</div><div class="s">연금·주택 · ${pct(f.locked.bal, total)}%</div></div>
      </div>
    </section>
    <section class="card" style="padding-top:6px;padding-bottom:6px">${groups}</section>
    ${loanCard(state, f)}`;
}
