// 추이: 순자산 선(6개월 / 1년 / 전체) → 최고·최저·총 증감 → 가용자산 / 장기자산 구성 → 월별 흐름 → 기록
import { monthFlow, allMonths, headline, CAT_COLOR, CAT_NAME } from '../flow.js';
import { records, goalStreak } from '../insights.js';
import { won, signed, pct } from '../fmt.js';
import { lineChart, flowBars } from '../chart.js';

export const RANGES = [['6m', '6개월', 6], ['1y', '1년', 12], ['all', '전체', Infinity]];
const short = (f, i) => (f.month === 1 || i === 0 ? `${String(f.year).slice(2)}.${f.month}` : String(f.month));

export function renderTrend(state) {
  const { months, memos, settings } = state.model;
  const ks = allMonths(months);
  const n = RANGES.find((r) => r[0] === state.trendRange)[2];
  const flows = ks.slice(-Math.min(n, ks.length)).map((k) => monthFlow(months, k));
  const last = flows.at(-1);
  const first = flows[0];
  const values = flows.map((f) => f.netWorth);
  const step = Math.ceil(flows.length / 12);
  const chart = lineChart({
    slots: flows.length,
    labels: flows.map((f, i) => (i % step === 0 || i === flows.length - 1 ? short(f, i) : '')),
    series: [{ values, color: 'var(--primary)', area: true, dots: flows.length <= 24 }],
    marks: flows.map((f, i) => ({ i, emoji: headline(memos, f)?.emoji })).filter((m) => m.emoji),
    ks: flows.map((f) => f.k),
    selectedK: state.k,
  });
  const hi = flows.reduce((b, f) => (f.netWorth > b.netWorth ? f : b), first);
  const lo = flows.reduce((b, f) => (f.netWorth < b.netWorth ? f : b), first);
  const change = last.netWorth - first.netWorth;

  const assets = last.accounts.filter((a) => a.cat !== 'loan');
  const byCat = ['save', 'stock', 'pension', 'house'].map((c) => ({ c, bal: assets.filter((a) => a.cat === c).reduce((s, a) => s + a.bal, 0) })).filter((x) => x.bal);
  const total = last.netWorth || 1;

  const flowList = flows.slice(-12);
  const issues = new Map(flowList.map((f) => [f.k, headline(memos, f)]).filter(([, h]) => h));
  const rec = records(months, settings.monthGoal);
  const yf = ks.filter((k) => Math.floor(k / 12) === last.year).map((k) => monthFlow(months, k));
  const ySpent = yf.reduce((s, f) => s + f.spent, 0);
  const yGain = yf.reduce((s, f) => s + f.gain, 0);

  return `
    <div class="chips-row">${RANGES.map(([id, name]) => `<button class="chip-btn" data-action="range" data-range="${id}" aria-pressed="${state.trendRange === id}">${name}</button>`).join('')}</div>
    <section class="card">
      <div class="label">순자산</div>
      <div class="big">${won(last.netWorth)}</div>
      <div class="sub-line">${flows.length > 1 ? `${flows.length - 1}개월 동안 <b class="${change >= 0 ? 'up' : 'down'}">${signed(change)}</b>` : '기록 첫 달'}</div>
      <div style="margin-top:12px">${chart}</div>
      <p class="muted" style="margin-top:6px">점 위 이모지는 그달 이슈 · 누르면 그 달 상세</p>
      <div class="metrics">
        <div><div class="mval up">${won(hi.netWorth)}</div><span class="mlabel">최고 · ${hi.year % 100}.${hi.month}</span></div>
        <div><div class="mval down">${won(lo.netWorth)}</div><span class="mlabel">최저 · ${lo.year % 100}.${lo.month}</span></div>
        <div><div class="mval ${change >= 0 ? 'up' : 'down'}">${signed(change)}</div><span class="mlabel">총 증감</span></div>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><h2>자산 구성</h2><span>${last.month}월 기준</span></div>
      <div class="split">
        <div><div class="k">가용자산 <span class="muted" style="display:inline">${pct(last.liquid.bal, total)}%</span></div><div class="v">${won(last.liquid.bal)}</div><div class="s">현금·비상금·주식</div></div>
        <div><div class="k">장기자산 <span class="muted" style="display:inline">${pct(last.locked.bal, total)}%</span></div><div class="v">${won(last.locked.bal)}</div><div class="s">ISA·IRP·퇴직연금·집</div></div>
      </div>
      <div class="stack">${byCat.map((x) => `<i style="flex:${x.bal};background:${CAT_COLOR[x.c]}"></i>`).join('')}</div>
      <div class="legend" style="margin-top:0">${byCat.map((x) => `<span><i class="lsq" style="background:${CAT_COLOR[x.c]}"></i>${CAT_NAME[x.c]} ${pct(x.bal, total)}%</span>`).join('')}</div>
    </section>
    <section class="card">
      <div class="card-head"><h2>달마다 모은 돈</h2><span>최근 ${flowList.length}개월</span></div>
      ${flowBars(flowList, { selectedK: state.k, issues })}
      <div class="legend"><span><i class="lsq" style="background:var(--c-save)"></i>넣은 돈(가용)</span><span><i class="lsq" style="background:var(--c-house)"></i>넣은 돈(장기)</span><span><i class="lsq" style="background:var(--down)"></i>꺼내 쓴 돈</span><span>○ 실제 모은 돈</span></div>
    </section>
    <section class="card"><h2 style="margin-bottom:8px">기록</h2><ul class="rows records">
      ${rec.high ? `<li><span style="font-size:20px">🏔️</span><span class="name">순자산 최고<small>${rec.high.year}년 ${rec.high.month}월</small></span><span class="amt">${won(rec.high.netWorth)}</span></li>` : ''}
      ${rec.best ? `<li><span style="font-size:20px">🏆</span><span class="name">가장 많이 모은 달<small>${rec.best.year}년 ${rec.best.month}월</small></span><span class="amt">${won(rec.best.saved)}</span></li>` : ''}
      ${settings.monthGoal ? `<li><span style="font-size:20px">🌰</span><span class="name">최장 연속 월 목표 달성<small>지금 ${goalStreak(months, settings.monthGoal, last.k)}개월째</small></span><span class="amt">${rec.longest}개월</span></li>` : ''}
      <li><span style="font-size:20px">💸</span><span class="name">${last.year}년 꺼내 쓴 돈<small>여행 통장은 빼고</small></span><span class="amt">${won(ySpent)}</span></li>
      <li><span style="font-size:20px">🌱</span><span class="name">${last.year}년 투자 손익<small>넣은 돈 빼고 불어난 만큼</small></span><span class="amt">${signed(yGain)}</span></li>
    </ul></section>`;
}
