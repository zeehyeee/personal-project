// 점검 = "그래서 지금 뭘 손봐야 하나": 지금 손볼 것 → 투자(비율·수익률) → 안전망(비상금·절세 한도) → AI와 상의하기(전체 요약 복사)
import { fromYm, allMonths, monthFlow } from '../flow.js';
import { investCheck, fullSummary, emergency, limits, todos, longPace } from '../insights.js';
import { lineChart } from '../chart.js';
import { won, signed, esc, bigWon } from '../fmt.js';
import { ICONS, accName, whoTag } from '../ui.js';

const COLOR = { stock: 'var(--c-stock)', save: 'var(--c-save)', pension: 'var(--c-pension)' };
const pctTxt = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

function todoCard(state) {
  const list = todos(state.model, state.k);
  if (!list.length) return '<section class="card"><div class="eyebrow">지금 손볼 것</div><p class="empty-note">지금은 손볼 게 없어요</p></section>';
  return `<section class="card"><div class="eyebrow">지금 손볼 것 <span>${list.length}개</span></div>
    <ul class="todos">${list.map((t) => `<li${t.action ? ` data-action="${t.action}" data-k="${state.k}" class="go"` : ''}><span class="e">${t.emoji}</span>
      <span class="t"><b>${esc(t.text)}</b>${t.sub ? `<small>${esc(t.sub)}</small>` : ''}</span>${t.action ? `<span class="chev">${ICONS.chev}</span>` : ''}</li>`).join('')}</ul></section>`;
}

function investCard(c) {
  const ratios = c.ratios.map((r) => `<li class="ratio">
      <div class="ratio-top"><span><i class="lsq" style="background:${COLOR[r.cat]}"></i>${r.name}</span>
        <span><b>${r.share.toFixed(0)}%</b>${r.target != null ? `<small> / 목표 ${r.target}% <span class="${Math.abs(r.diff) >= 5 ? (r.diff > 0 ? 'up' : 'down') : ''}">${r.diff >= 0 ? '+' : ''}${r.diff.toFixed(0)}%p</span></small>` : ''}</span></div>
      <div class="bar" style="background:var(--grey-100)"><i style="width:${Math.min(100, r.share)}%;background:${COLOR[r.cat]}"></i>${r.target != null ? `<em class="target" style="left:${r.target}%"></em>` : ''}</div>
    </li>`).join('');
  const accs = c.accounts.filter((a) => a.principal !== a.bal);
  return `<div class="grp-head"><b>투자</b></div>
    <section class="card"><p class="blk-note">주식·현금·연금 안에서의 비율 (집 제외)</p>
      <ul class="ratios">${ratios}</ul>
      ${c.hasTargets ? '' : '<p class="muted" style="margin-top:10px">시트 Settings에 목표 비율을 넣으면 목표와 비교해요</p>'}
      ${accs.length ? `<p class="grp" style="margin-top:18px">원금 대비 수익률</p><ul class="rows">${accs.map((a) => `<li><span class="dot" style="background:${COLOR[a.cat]}"></span>
          <span class="name">${esc(accName(a))}${whoTag(a.who)}<small>원금 ${won(a.principal)}</small></span>
          <span class="amt">${won(a.bal)}<small class="${a.ret >= 0 ? 'up' : 'down'}">${pctTxt(a.ret)}</small></span></li>`).join('')}</ul>` : ''}
      <p class="grp" style="margin-top:18px">투자 수익</p>
      <div class="metrics">${c.gains.map((g) => `<div><div class="mval ${g.gain > 0 ? 'up' : g.gain < 0 ? 'down' : ''}">${signed(g.gain)}</div><span class="mlabel">최근 ${g.n}개월</span></div>`).join('')}</div>
    </section>`;
}

function safetyCard(state, f) {
  const { settings, months } = state.model;
  const em = emergency(f, settings);
  const lims = limits(months, f.year, settings, state.k);
  if (!em && !lims.length) return '';
  return `<div class="grp-head"><b>안전망</b></div>
    <section class="card">
      ${em ? `<div class="card-head"><span class="label">비상금</span><span>${won(em.bal)}</span></div>
        ${em.months != null ? `<div class="big">${em.months.toFixed(1)}<span class="big-unit">개월치</span></div>
          <div class="sub-line">필수 고정지출 ${won(em.fixed)} 기준 · 권장 3~6개월</div>
          <div class="bar" style="margin-top:12px"><i class="${em.months >= 3 ? 'done' : ''}" style="width:${Math.min(100, (em.months / 6) * 100)}%"></i><em class="target" style="left:50%"></em></div>
          <div class="scale"><span>0</span><span>3개월</span><span>6개월</span></div>`
          : '<p class="muted">시트 Settings에 monthlyFixed(필수 고정지출)를 넣으면 몇 개월 버틸 수 있는지 보여줘요</p>'}` : ''}
      ${lims.length ? `<ul class="nums" style="margin-top:16px">${lims.map((l) => `<li><span class="n">${l.name}</span><b>${won(l.used)} <small class="muted" style="display:inline">/ ${won(l.limit)}</small></b></li>`).join('')}</ul>` : ''}
    </section>`;
}

// 만약에 계산기: 월 저축 더하기 · 수익률 · 성과급을 바꾸면 장기 목표 날짜·금액이 바로 바뀐다
const WI = {
  inc: { q: '월 저축을 더하면', opts: [[0, '그대로'], [1e5, '+10만'], [2e5, '+20만'], [36e4, '+36만'], [5e5, '+50만']], own: ['월', '만 원 더'] },
  r: { q: '투자 자산 연 수익률', opts: [[0, '0%'], [0.05, '5%'], [0.07, '7%'], [0.1, '10%']], own: ['연', '%'] },
  bonus: { q: '성과급', opts: null },
};
export function whatIfResult(state) {
  const { months, settings } = state.model;
  const lp = longPace(months, settings, state.k);
  if (!lp) return '';
  const w = state.whatIf;
  const n = lp.monthsLeft;
  const base = lp.project({});
  const what = lp.project({ inc: w.inc, r: w.r, bonusAmt: w.bonus ?? lp.bonus });
  const firstAt = (p) => { const i = p.findIndex((v) => v >= lp.goal); return i < 0 ? null : i; };
  const rb = firstAt(base);
  const rw = firstAt(what);
  const at = (i) => { const d = fromYm(lp.k + i); return `${d.year}년 ${d.month}월`; };
  const dv = what[n] - base[n];
  const dm = rb != null && rw != null ? rb - rw : 0;
  let d2 = '';
  if (rw != null && rw <= n) d2 = dm > 0 ? `기한 안에 도착 · ${dm}개월 빨라요` : '기한 안에 도착';
  else if (rw != null) d2 = dm > 0 ? `${dm}개월 빨라요 · 기한보다 ${rw - n}개월 늦어요` : dm < 0 ? `${-dm}개월 늦어져요` : `기한보다 ${rw - n}개월 늦어요`;
  const cls = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : 'same');
  // 그래프: 지금까지(회색) · 지금 그대로(점선) · 만약에(주황)
  const hist = allMonths(months).filter((x) => x <= state.k).map((x) => monthFlow(months, x).netWorth);
  const h0 = hist.length - 1;
  const slots = h0 + n + 1;
  const pad = (arr, off) => Array.from({ length: slots }, (_, i) => (i >= off && i - off < arr.length ? arr[i - off] : null));
  const labels = Array.from({ length: slots }, (_, i) => { const d = fromYm(lp.k - h0 + i); return d.month === 1 ? `${String(d.year).slice(2)}년` : ''; });
  const chart = lineChart({
    slots, height: 160, showMax: false, labels,
    yMin: Math.min(...hist, ...what.slice(0, n + 1)) * 0.95,
    series: [
      { values: pad(what.slice(0, n + 1), h0), color: 'var(--primary)', width: 2.6 },
      { values: pad(base.slice(0, n + 1), h0), color: 'var(--grey-500)', width: 1.5, dashed: true },
      { values: pad(hist, 0), color: 'var(--grey-300)', width: 2.2 },
    ],
    guides: [{ v: lp.goal, label: won(lp.goal), color: 'var(--grey-500)' }],
  });
  return `<div class="wi-res"><div class="two">
      <div><div class="k">${lp.end.year}년 ${lp.end.month}월 순자산</div><div class="v">${bigWon(won(what[n]))}</div><div class="d ${cls(dv)}">${dv ? `지금 그대로보다 ${signed(dv)}` : '지금 그대로'}</div></div>
      <div><div class="k">${won(lp.goal)} 도착</div><div class="v date">${rw == null ? '—' : at(rw)}</div><div class="d ${cls(dm)}">${d2}</div></div>
    </div></div>
    <div class="wi-chart">${chart}</div>
    <div class="legend"><span><i class="lsq" style="background:var(--primary)"></i>만약에</span><span><i class="ldash"></i>지금 그대로</span><span><i class="lsq" style="background:var(--grey-300)"></i>지금까지</span></div>`;
}

function whatIfCard(state) {
  const { months, settings } = state.model;
  const lp = longPace(months, settings, state.k);
  if (!lp) return '';
  const w = state.whatIf;
  const bonusOpts = lp.bonus ? [[lp.bonus, '전부 저축'], [lp.bonus - 1e6, `${won(lp.bonus - 1e6)} (100만 여행)`], [0, '저축 안 함']] : null;
  const pills = (key, opts) => `<div class="pills">${opts.map(([v, l]) => `<button class="pill" data-action="wi" data-key="${key}" data-v="${v}" aria-pressed="${!w.own[key] && (w[key] ?? lp.bonus) === v}">${l}</button>`).join('')}${key in w.own ? `<button class="pill" data-action="wi-own" data-key="${key}" aria-pressed="${w.own[key]}">직접 입력</button>` : ''}</div>
    ${key in w.own && w.own[key] ? `<div class="own"><span>${WI[key].own[0]}</span><input inputmode="decimal" data-wi="${key}" value="${esc(w.text[key] || '')}" placeholder="${key === 'inc' ? '30' : '6'}"><span>${WI[key].own[1]}</span></div>` : ''}`;
  return `<div class="grp-head"><b>만약에</b></div>
    <section class="card whatif"><p class="blk-note">${lp.end.year}년 ${won(lp.goal)}까지 · 눌러서 바꿔 보기</p>
      <p class="wi-q">${WI.inc.q} <span>(지금 월평균 ${won(lp.avg)})</span></p>${pills('inc', WI.inc.opts)}
      <p class="wi-q">${WI.r.q}</p>${pills('r', WI.r.opts)}
      ${bonusOpts ? `<p class="wi-q">성과급 (매년 ${settings.bonusMonth}월, 실수령 ${won(lp.bonus)})</p>${pills('bonus', bonusOpts)}` : ''}
      <div id="wi-out">${whatIfResult(state)}</div>
      <p class="wi-note">지금 그대로 = 최근 1년 월평균 저축${lp.bonus ? ' + 성과급 전부 저축' : ''} + 수익 0%. 주택 지불금·현금(비상금)은 수익 0%로 계산해요</p>
    </section>`;
}

export function renderCheck(state) {
  const ks = allMonths(state.model.months);
  const c = investCheck(state.model, state.k);
  const { year, month } = fromYm(state.k);
  return `
    <div class="nav"><button class="icon-btn" data-action="month" data-d="-1" ${state.k <= ks[0] ? 'disabled' : ''} aria-label="이전 달">${ICONS.prev}</button>
      <b>${year}년 ${month}월 기준</b>
      <button class="icon-btn" data-action="month" data-d="1" ${state.k >= ks.at(-1) ? 'disabled' : ''} aria-label="다음 달">${ICONS.next}</button></div>
    ${todoCard(state)}
    ${investCard(c)}
    ${safetyCard(state, c.f)}
    <div class="grp-head"><b>AI와 상의하기</b></div>
    <section class="card"><p class="blk-note">순자산·목표·이번 달·투자·비상금을 한 번에 복사해요</p>
      <button class="more primary" style="margin-top:0" data-action="copy-summary">요약 복사하기</button>
      <details class="peek"><summary>복사될 내용 보기</summary><pre>${esc(fullSummary(state.model, state.k))}</pre></details>
    </section>
    ${whatIfCard(state)}
    <p class="foot">숫자는 시트 기준이고, 투자 신호는 참고용이에요</p>`;
}
