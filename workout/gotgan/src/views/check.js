// 점검: 투자 비율·수익률·투자 수익·검토 신호 / 비상금 몇 개월 / ISA·IRP 한도 / AI와 상의하기(사실 요약 복사)
import { fromYm, allMonths } from '../flow.js';
import { investCheck, investSummary, emergency, limits } from '../insights.js';
import { won, signed, esc } from '../fmt.js';
import { ICONS, ring } from '../ui.js';

const COLOR = { stock: 'var(--c-stock)', save: 'var(--c-save)', pension: 'var(--c-pension)' };

export function renderCheck(state) {
  const ks = allMonths(state.model.months);
  const c = investCheck(state.model, state.k);
  const { settings } = state.model;
  const em = emergency(c.f, settings);
  const lims = limits(state.model.months, c.f.year, settings, state.k);
  const { year, month } = fromYm(state.k);
  const pctTxt = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;

  const ratios = c.ratios.map((r) => `<li class="ratio">
      <div class="ratio-top"><span><i class="lsq" style="background:${COLOR[r.cat]}"></i>${r.name}</span>
        <span><b>${r.share.toFixed(0)}%</b>${r.target != null ? `<small> / 목표 ${r.target}% <span class="${Math.abs(r.diff) >= 5 ? (r.diff > 0 ? 'up' : 'down') : ''}">${r.diff >= 0 ? '+' : ''}${r.diff.toFixed(0)}%p</span></small>` : ''}</span></div>
      <div class="bar" style="background:var(--grey-100)"><i style="width:${Math.min(100, r.share)}%;background:${COLOR[r.cat]}"></i>${r.target != null ? `<em class="target" style="left:${r.target}%"></em>` : ''}</div>
    </li>`).join('');

  return `
    <div class="nav"><button class="icon-btn" data-action="month" data-d="-1" ${state.k <= ks[0] ? 'disabled' : ''} aria-label="이전 달">${ICONS.prev}</button>
      <b>${year}년 ${month}월 기준</b>
      <button class="icon-btn" data-action="month" data-d="1" ${state.k >= ks.at(-1) ? 'disabled' : ''} aria-label="다음 달">${ICONS.next}</button></div>

    <section class="card">
      <div class="card-head"><h2>앱이 본 신호</h2><span>판단은 직접, 앱은 사실만</span></div>
      ${c.signals.length ? `<ul class="points">${c.signals.map((s) => `<li><span class="e">${s.emoji}</span><span class="t">${esc(s.text)}</span></li>`).join('')}</ul>`
        : `<p class="empty-note">${c.hasTargets ? '지금은 목표 비율 안에 있어요 👍' : '시트 Settings에 목표 비율을 넣으면 비교 신호를 보여줘요'}</p>`}
      <button class="more primary" data-action="copy-invest">🤖 AI와 상의하기 · 요약 복사</button>
      <details class="peek"><summary>복사될 내용 보기</summary><pre>${esc(investSummary(state.model, state.k))}</pre></details>
    </section>

    <section class="card">
      <div class="card-head"><h2>투자 비율</h2><span>주식·현금·연금 안에서 (집 제외)</span></div>
      <ul class="ratios">${ratios}</ul>
    </section>

    <section class="card">
      <div class="card-head"><h2>수익률</h2><span>원금 대비</span></div>
      ${c.accounts.length ? `<ul class="rows">${c.accounts.map((a) => `<li><span class="dot" style="background:${COLOR[a.cat]}"></span>
          <span class="name">${esc(a.sub)}${a.who !== 'with' ? `<span class="who">${esc(a.who)}</span>` : ''}<small>원금 ${won(a.principal)}</small></span>
          <span class="amt">${won(a.bal)}<small class="${a.ret >= 0 ? 'up' : 'down'}">${pctTxt(a.ret)}</small></span></li>`).join('')}</ul>
          ${c.stockRet != null ? `<p class="list-note" style="margin-top:8px">주식 전체 수익률 <b class="${c.stockRet >= 0 ? 'up' : 'down'}">${pctTxt(c.stockRet)}</b></p>` : ''}`
        : '<p class="empty-note">시트 주식·연금 행에 원금누계가 있으면 수익률이 보여요</p>'}
      <div class="metrics">${c.gains.map((g) => `<div><div class="mval ${g.gain > 0 ? 'up' : g.gain < 0 ? 'down' : ''}">${signed(g.gain)}</div><span class="mlabel">최근 ${g.n}개월 투자 수익</span></div>`).join('')}</div>
    </section>

    ${em ? `<section class="card">
      <div class="card-head"><h2>비상금</h2><span>${won(em.bal)}</span></div>
      ${em.months != null ? `<div class="big">${em.months.toFixed(1)}<span class="big-unit">개월치</span></div>
        <div class="sub-line">필수 고정지출 ${won(em.fixed)} 기준 · 권장 3~6개월</div>
        <div class="bar" style="margin-top:12px"><i class="${em.months >= 3 ? 'done' : ''}" style="width:${Math.min(100, (em.months / 6) * 100)}%"></i><em class="target" style="left:50%"></em></div>
        <div class="scale"><span>0</span><span>3개월</span><span>6개월</span></div>`
        : '<p class="empty-note">시트 Settings에 monthlyFixed(필수 고정지출)를 넣으면 몇 개월 버틸 수 있는지 보여줘요</p>'}
      ${em.goal ? `<div class="bar-row"><span>비상금 목표 ${won(em.goal)}</span><b class="${em.bal >= em.goal ? 'done' : ''}">${em.pct}%</b></div><div class="bar"><i class="${em.bal >= em.goal ? 'done' : ''}" style="width:${Math.min(100, em.pct)}%"></i></div>` : ''}
    </section>` : ''}

    ${lims.length ? `<section class="card"><div class="card-head"><h2>절세 한도</h2><span>${c.f.year}년</span></div>
      <ul class="gbadges">${lims.map((l) => `<li class="gbadge${l.used >= l.limit ? ' done' : ''}">${ring(l.used / l.limit, l.id === 'isa' ? '🧺' : '🧾', 'var(--c-pension)')}
        <span class="gtext"><b>${l.name}</b><small>${won(l.used)} / ${won(l.limit)}<br>${l.used >= l.limit ? '다 채웠어요' : `${won(l.limit - l.used)} 남음`}</small></span></li>`).join('')}</ul></section>` : ''}
    <p class="foot">숫자는 시트 기준이고, 신호는 참고용이에요</p>`;
}
