// 흐름: 한 해 동안 매달 넣은 돈·꺼내 쓴 돈·실제 모은 돈, 그달 이슈를 그래프 위에 바로
import { yearFlow, allMonths, fromYm, headline, reasonOf, issueOf, emojiFor } from '../flow.js';
import { won, signed, pct, esc } from '../fmt.js';
import { timeline } from '../chart.js';

function yearNav(state, years) {
  const y = state.year;
  return `<div class="nav">
    <button data-action="year" data-d="-1" aria-label="이전 해" ${y <= years[0] ? 'disabled' : ''}>‹</button>
    <b>${y}년</b>
    <button data-action="year" data-d="1" aria-label="다음 해" ${y >= years.at(-1) ? 'disabled' : ''}>›</button>
  </div>`;
}

export function renderYear(state) {
  const { months, memos, settings } = state.model;
  const years = [...new Set(allMonths(months).map((k) => fromYm(k).year))];
  const y = yearFlow(months, state.year);
  const goal = settings.yearGoal;
  const issues = new Map(y.months.map((f) => [f.month, headline(memos, f)]).filter(([, h]) => h));
  const selected = fromYm(state.k).year === state.year ? fromYm(state.k).month : null;
  const outs = y.months.flatMap((f) => f.accounts.filter((a) => a.spent > 0).map((a) => ({ f, a, reason: reasonOf(memos, f, a) || issueOf(memos, f) })));
  const unplanned = y.spent - y.spentPlanned;

  const monthRows = [...y.months].reverse().map((f) => {
    const h = headline(memos, f);
    return `<li data-action="open-month" data-k="${f.k}">
      <span class="m">${f.month}월</span>
      <span class="h">${h ? `${h.emoji} <b>${esc(h.text)}</b>${h.amount ? ` ${signed(-h.amount)}` : ''}` : f.hasPrev ? '꺼낸 돈 없이 다 모았어요' : '기록 시작'}</span>
      <span class="v num">${signed(f.saved)}<small class="${f.spent ? 'down' : ''}">넣은 ${won(f.deposit)}${f.spent ? ` · 쓴 ${won(f.spent)}` : ''}</small></span>
    </li>`;
  }).join('');

  return `${yearNav(state, years)}
    <section class="hero">
      <div class="mascot"><span class="bubble">${y.spent ? `올해 꺼내 쓴 돈<br>${won(y.spent)}도 다 기록했어요` : '올해는 꺼내 쓴 돈<br>없이 모았어요!'}</span><span class="pet">🐿️</span></div>
      <div class="hero-label">${state.year}년 실제로 모은 돈</div>
      <div class="hero-amt num">${won(y.saved)}</div>
      <div class="hero-sub">넣은 돈 <b class="num">${won(y.deposit)}</b>${y.spent ? ` − 꺼내 쓴 돈 <b class="num down">${won(y.spent)}</b>` : ''}</div>
      ${goal ? `<div class="goal"><div class="goal-row"><span>올해 목표 ${won(goal)} · 넣은 돈 ${pct(y.goalDeposit, goal)}%</span><b>실제 ${pct(y.saved, goal)}%</b></div>
        <div class="bar"><i style="width:${Math.min(100, pct(y.goalDeposit, goal))}%;opacity:.35"></i><i style="width:${Math.max(0, Math.min(100, pct(y.saved, goal)))}%"></i></div></div>` : ''}
      <div class="hero-stats">
        <div><span>쓸 수 있는 돈</span><b class="num">${signed(y.liquidSaved)}</b></div>
        <div><span>묶인 돈</span><b class="num">${signed(y.lockedSaved)}</b></div>
        <div><span>투자 손익</span><b class="num ${y.gain > 0 ? 'up' : y.gain < 0 ? 'down' : ''}">${signed(y.gain)}</b></div>
      </div>
    </section>
    <section class="card">
      <div class="sec-title"><h2>달마다 돈 흐름</h2><span>달을 누르면 리포트</span></div>
      ${timeline(y.months, { year: state.year, selected, issues })}
      <div class="legend" style="margin-top:8px;flex-wrap:wrap;gap:4px 10px;justify-content:flex-start">
        <span><i class="dot" style="display:inline-block;background:var(--c-save)"></i> 넣은 돈(쓸 수 있는)</span>
        <span><i class="dot" style="display:inline-block;background:var(--c-house);opacity:.55"></i> 넣은 돈(묶인)</span>
        <span><i class="dot" style="display:inline-block;background:var(--red)"></i> 꺼내 쓴 돈</span>
        <span><i class="dot" style="display:inline-block;background:var(--plan)"></i> 계획된 지출</span>
        <span>○ 실제 모은 돈</span>
      </div>
    </section>
    <section class="card"><h2>달별 한 줄</h2><p class="lead">그달 무슨 일이 있었는지 바로 보여요</p><ul class="months">${monthRows}</ul></section>
    ${outs.length ? `<section class="card"><div class="sec-title"><h2>올해 꺼내 쓴 돈</h2><span>예상 밖 ${won(unplanned)} · 계획 ${won(y.spentPlanned)}</span></div>
      <ul class="rows">${outs.map(({ f, a, reason }) => `<li data-action="open-month" data-k="${f.k}" style="cursor:pointer">
        <span style="font-size:18px">${reason ? emojiFor(reason) : a.planned ? '✈️' : '💸'}</span>
        <span class="name">${esc(reason || '사유 없음')}<small>${f.month}월 · ${esc(a.sub)}</small></span>
        <span class="amt num ${a.planned ? 'plan' : 'down'}">${signed(-a.spent)}</span></li>`).join('')}</ul></section>` : ''}`;
}
