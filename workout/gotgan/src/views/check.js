// 점검 = "그래서 지금 뭘 손봐야 하나": 지금 손볼 것 → 투자(비율·수익률) → 안전망(비상금·절세 한도) → AI와 상의하기(전체 요약 복사)
import { fromYm, allMonths } from '../flow.js';
import { investCheck, fullSummary, emergency, limits, todos } from '../insights.js';
import { won, signed, esc } from '../fmt.js';
import { ICONS, accName, whoTag } from '../ui.js';

const COLOR = { stock: 'var(--c-stock)', save: 'var(--c-save)', pension: 'var(--c-pension)' };
const pctTxt = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

function todoCard(state) {
  const list = todos(state.model, state.k);
  if (!list.length) return '<section class="card"><div class="card-head"><span class="label">지금 손볼 것</span></div><p class="empty-note">지금은 손볼 게 없어요</p></section>';
  return `<section class="card"><div class="card-head"><span class="label">지금 손볼 것</span><span>${list.length}개</span></div>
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
  return `<div class="grp-head"><b>투자</b><span class="muted">주식·현금·연금 안에서 (집 제외)</span></div>
    <section class="card">
      <ul class="ratios">${ratios}</ul>
      ${c.hasTargets ? '' : '<p class="muted" style="margin-top:10px">시트 Settings에 목표 비율을 넣으면 목표와 비교해요</p>'}
      ${accs.length ? `<p class="grp" style="margin-top:18px">원금 대비 수익률</p><ul class="rows">${accs.map((a) => `<li><span class="dot" style="background:${COLOR[a.cat]}"></span>
          <span class="name">${esc(accName(a))}${whoTag(a.who)}<small>원금 ${won(a.principal)}</small></span>
          <span class="amt">${won(a.bal)}<small class="${a.ret >= 0 ? 'up' : 'down'}">${pctTxt(a.ret)}</small></span></li>`).join('')}</ul>` : ''}
      <div class="metrics">${c.gains.map((g) => `<div><div class="mval ${g.gain > 0 ? 'up' : g.gain < 0 ? 'down' : ''}">${signed(g.gain)}</div><span class="mlabel">최근 ${g.n}개월 투자 수익</span></div>`).join('')}</div>
    </section>`;
}

function safetyCard(state, f) {
  const { settings, months } = state.model;
  const em = emergency(f, settings);
  const lims = limits(months, f.year, settings, state.k);
  if (!em && !lims.length) return '';
  return `<div class="grp-head"><b>안전망</b><span class="muted">비상금 · 절세 한도</span></div>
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
    <div class="grp-head"><b>AI와 상의하기</b><span class="muted">순자산·목표·이번 달·투자·비상금을 한 번에</span></div>
    <section class="card">
      <button class="more primary" style="margin-top:0" data-action="copy-summary">요약 복사하기</button>
      <details class="peek"><summary>복사될 내용 보기</summary><pre>${esc(fullSummary(state.model, state.k))}</pre></details>
    </section>
    <p class="foot">숫자는 시트 기준이고, 투자 신호는 참고용이에요</p>`;
}
