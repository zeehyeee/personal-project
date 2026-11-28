// 추이: 칩으로 고르는 12개월 그래프 → 목표 고리 → 기록
import { monthFlow, allMonths, headline, CAT_COLOR } from '../flow.js';
import { yearPace, emergency, limits, records, goalStreak } from '../insights.js';
import { won, signed, pct } from '../fmt.js';
import { flowBars, stackBars } from '../chart.js';
import { ring } from '../ui.js';

export const METRICS = [['saved', '실제 모은 돈'], ['liquid', '쓸 수 있는 돈'], ['worth', '모은 돈 전체'], ['loan', '대출']];

function chartCard(state, flows) {
  const m = state.trendMetric;
  const last = flows.at(-1);
  const first = flows[0];
  let head;
  let chart;
  let legend = '';
  if (m === 'saved') {
    const sum = flows.filter((f) => f.hasPrev).reduce((s, f) => s + f.saved, 0);
    const n = flows.filter((f) => f.hasPrev).length || 1;
    head = [`최근 ${flows.length}개월 실제 모은 돈`, won(sum), `월평균 ${won(sum / n)} · 꺼내 쓴 돈 ${won(flows.reduce((s, f) => s + f.spent, 0))}`];
    const issues = new Map(flows.map((f) => [f.k, headline(state.model.memos, f)]).filter(([, h]) => h));
    chart = flowBars(flows, { selectedK: state.k, issues });
    legend = `<span><i class="lsq" style="background:var(--c-save)"></i>넣은 돈(쓸 수 있는)</span><span><i class="lsq" style="background:var(--c-house)"></i>넣은 돈(묶인)</span>
      <span><i class="lsq" style="background:var(--down)"></i>꺼내 쓴 돈</span><span><i class="lsq" style="background:var(--plan)"></i>계획된 지출</span><span>○ 실제 모은 돈</span>`;
  } else if (m === 'liquid' || m === 'worth') {
    const v = (f) => (m === 'liquid' ? f.liquid.bal : f.netWorth);
    head = [m === 'liquid' ? `${last.month}월 쓸 수 있는 돈 (현금·주식)` : `${last.month}월 모은 돈 전체`, won(v(last)), `${flows.length}개월 전보다 ${signed(v(last) - v(first))}`];
    const parts = m === 'liquid'
      ? (f) => ['save', 'stock'].map((c) => [f.accounts.filter((a) => a.cat === c).reduce((s, a) => s + a.bal, 0), CAT_COLOR[c]])
      : (f) => [[f.locked.bal, 'var(--c-house)'], [f.liquid.bal, 'var(--c-save)']];
    chart = stackBars(flows, parts, { selectedK: state.k });
    legend = m === 'liquid' ? '<span><i class="lsq" style="background:var(--c-save)"></i>현금</span><span><i class="lsq" style="background:var(--c-stock)"></i>주식</span>'
      : '<span><i class="lsq" style="background:var(--c-save)"></i>쓸 수 있는 돈</span><span><i class="lsq" style="background:var(--c-house)"></i>묶인 돈</span>';
  } else {
    const withLoan = flows.filter((f) => f.loanBal != null);
    if (!withLoan.length) return '<section class="card"><p class="empty-note">시트에 대출 기록이 없어요</p></section>';
    const repaid = withLoan.reduce((s, f) => s + f.loanRepaid, 0);
    head = ['남은 대출', won(withLoan.at(-1).loanBal), `최근 ${withLoan.length}개월 동안 ${won(repaid)} 갚았어요`];
    chart = stackBars(withLoan, (f) => [[f.loanBal, 'var(--c-loan)']], { selectedK: state.k });
  }
  return `<section class="card">
    <div class="label">${head[0]}</div><div class="big">${head[1]}</div><div class="sub-line" style="margin-bottom:14px">${head[2]}</div>
    ${chart}${legend ? `<div class="legend">${legend}</div>` : ''}</section>`;
}

function goalsCard(state, latest) {
  const { months, settings } = state.model;
  const f = monthFlow(months, latest);
  const items = [];
  const pace = yearPace(months, f.year, settings.yearGoal, latest);
  if (pace?.goal) {
    const p = pace.saved / pace.goal;
    items.push({ done: p >= 1, p, icon: '🌰', name: `올해 목표 ${won(pace.goal)}`, text: p >= 1 ? `${pace.reached}월에 달성!` : `실제 ${won(pace.saved)} · ${pct(pace.saved, pace.goal)}%<br>${pace.reach ? `${pace.reach}월 달성 예상` : `연말 예상 ${pct(pace.projected, pace.goal)}%`}` });
  }
  const em = emergency(f, settings);
  if (em?.goal) items.push({ done: em.bal >= em.goal, p: em.bal / em.goal, icon: '🛟', color: 'var(--c-save)', name: `비상금 ${won(em.goal)}`, text: `지금 ${won(em.bal)} · ${em.pct}%` });
  for (const l of limits(months, f.year, settings, latest)) {
    items.push({ done: l.used >= l.limit, p: l.used / l.limit, icon: l.id === 'isa' ? '🧺' : '🧾', color: 'var(--c-pension)', name: l.name, text: `올해 ${won(l.used)} / ${won(l.limit)}` });
  }
  if (!items.length) return '';
  return `<section class="card"><div class="card-head"><h2>목표</h2><span>${f.year}년 · ${f.month}월까지</span></div>
    <ul class="gbadges">${items.map((g) => `<li class="gbadge${g.done ? ' done' : ''}">${ring(g.p, g.icon, g.color)}<span class="gtext"><b>${g.name}</b><small>${g.text}</small></span></li>`).join('')}</ul></section>`;
}

function recordsCard(state, latest) {
  const { months, settings } = state.model;
  const f = monthFlow(months, latest);
  const rec = records(months, settings.monthGoal);
  const yearFlows = allMonths(months).filter((k) => Math.floor(k / 12) === f.year).map((k) => monthFlow(months, k));
  const spent = yearFlows.reduce((s, x) => s + x.spent, 0);
  const planned = yearFlows.reduce((s, x) => s + x.spentPlanned, 0);
  const gain = yearFlows.reduce((s, x) => s + x.gain, 0);
  const rows = [];
  if (rec.best) rows.push(['🏆', '가장 많이 모은 달', `${rec.best.year}년 ${rec.best.month}월`, won(rec.best.saved)]);
  if (settings.monthGoal) rows.push(['🌰', '최장 연속 목표 달성', `지금 ${goalStreak(months, settings.monthGoal, latest)}개월째`, `${rec.longest}개월`]);
  rows.push(['💸', `${f.year}년 꺼내 쓴 돈`, `예상 밖 ${won(spent - planned)} · 계획 ${won(planned)}`, won(spent)]);
  rows.push(['🌱', `${f.year}년 투자 손익`, '넣은 돈 빼고 불어난 만큼', signed(gain)]);
  return `<section class="card"><h2 style="margin-bottom:8px">기록</h2><ul class="rows records">${rows.map(([e, a, b, v]) => `<li><span style="font-size:20px">${e}</span><span class="name">${a}<small>${b}</small></span><span class="amt">${v}</span></li>`).join('')}</ul></section>`;
}

export function renderTrend(state) {
  const ks = allMonths(state.model.months);
  const flows = ks.slice(-12).map((k) => monthFlow(state.model.months, k));
  const latest = ks.at(-1);
  return `<div class="chips-row">${METRICS.map(([id, name]) => `<button class="chip-btn" data-action="metric" data-metric="${id}" aria-pressed="${state.trendMetric === id}">${name}</button>`).join('')}</div>
    ${chartCard(state, flows)}${goalsCard(state, latest)}${recordsCard(state, latest)}`;
}
