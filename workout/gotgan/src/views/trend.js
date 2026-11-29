// 홈의 펼치기: 장기 목표가 있으면 목표 트래킹(goalFold), 없으면 연간 추이(trendFold)
import { monthFlow, allMonths, fromYm } from '../flow.js';
import { longPace } from '../insights.js';
import { won, signed, pct } from '../fmt.js';
import { fold } from '../ui.js';
import { lineChart } from '../chart.js';

export const RANGES = [['1y', '1년', 12], ['all', '전체', Infinity]];
const short = (f, i) => (f.month === 1 || i === 0 ? `${String(f.year).slice(2)}.${f.month}` : String(f.month));

function worthChart(flows) {
  const first = flows[0];
  const step = Math.ceil(flows.length / 12);
  const chart = lineChart({
    slots: flows.length, height: 160, showMax: false, tips: true,
    labels: flows.map((f, i) => (i % step === 0 || i === flows.length - 1 ? short(f, i) : '')),
    series: [{ values: flows.map((f) => f.netWorth), color: 'var(--primary)', area: true, dots: flows.length <= 24 }],
  });
  const hi = flows.reduce((b, f) => (f.netWorth > b.netWorth ? f : b), first);
  const lo = flows.reduce((b, f) => (f.netWorth < b.netWorth ? f : b), first);
  return `<p class="grp" style="margin-top:14px">순자산</p><div style="margin:4px -4px 0">${chart}</div>
    <div class="metrics" style="margin-top:8px">
      <div><div class="mval">${won(hi.netWorth)}</div><span class="mlabel">최고 · ${hi.year % 100}.${hi.month}</span></div>
      <div><div class="mval">${won(lo.netWorth)}</div><span class="mlabel">최저 · ${lo.year % 100}.${lo.month}</span></div>
      <div><div class="mval ${flows.at(-1).netWorth - first.netWorth >= 0 ? 'up' : 'down'}">${signed(flows.at(-1).netWorth - first.netWorth)}</div><span class="mlabel">늘어난 만큼</span></div>
    </div>`;
}

// 연도별: 모은 돈 · 투자 수익 · 쓴 돈 · 총 모은 돈 (올해는 목표 대비)
function yearsList(state, all) {
  const years = [...new Set(all.map((f) => f.year))];
  const goal = state.model.settings.yearGoal;
  const latestYear = years.at(-1);
  const rows = years.map((y) => {
    const list = all.filter((f) => f.year === y);
    const s = (g) => list.reduce((t, x) => t + g(x), 0);
    const total = s((x) => x.grown);
    return `<li class="yrow2">
      <div class="yr-head"><b>${y}년</b><span class="muted">${list.length < 12 ? `${list.length}개월` : ''}${y === latestYear && goal ? `${list.length < 12 ? ' · ' : ''}목표의 ${pct(total, goal)}%` : ''}</span><b class="yr-total ${total < 0 ? 'down' : ''}">${signed(total)}</b></div>
      <div class="yr-sub"><span>모은 돈 ${won(s((x) => x.deposit))}</span><span>투자 수익 ${signed(s((x) => x.profit))}</span><span>쓴 돈 ${won(s((x) => x.spent))}</span></div>
    </li>`;
  }).reverse().join('');
  return `<p class="grp" style="margin-top:18px">연도별 총 모은 돈</p><ul class="yrows">${rows}</ul>`;
}

// 홈의 펼치기: 순자산 선(1년 / 전체) + 연도별
export function trendFold(state) {
  const { months } = state.model;
  const all = allMonths(months).map((k) => monthFlow(months, k));
  if (all.length < 2) return '';
  const n = RANGES.find((r) => r[0] === state.trendRange)?.[2] ?? 12;
  const flows = all.slice(-Math.min(n, all.length));
  const change = flows.at(-1).netWorth - flows[0].netWorth;
  const body = `<div class="seg">${RANGES.map(([id, name]) => `<button data-action="range" data-range="${id}" aria-pressed="${state.trendRange === id}">${name}</button>`).join('')}</div>
    ${worthChart(flows)}
    ${yearsList(state, all)}`;
  return fold({ title: '📈 연간 추이', sum: `${flows.length - 1}개월 ${signed(change)}` }, body);
}

// 장기 목표 트래킹 (홈의 펼치기): 지금 → 목표 기한까지 한 그래프. 실제 순자산 · 목표 경로 · 지금 페이스
export function goalFold(state) {
  const { months, settings } = state.model;
  const ks = allMonths(months);
  const latest = ks.at(-1);
  const lp = longPace(months, settings, latest);
  if (!lp) return trendFold(state);
  const all = ks.map((k) => monthFlow(months, k));
  const start = ks[0];
  const end = Math.max(lp.endK, latest);
  const slots = end - start + 1;
  const last = latest - start;
  const actual = Array(slots).fill(null);
  for (const f of all) actual[f.k - start] = f.netWorth;
  const path = Array(slots).fill(null);
  const pace = Array(slots).fill(null);
  for (let i = last; i < slots; i++) {
    const t = lp.monthsLeft ? (i - last) / lp.monthsLeft : 1;
    path[i] = lp.nw + (lp.goal - lp.nw) * Math.min(1, t);
    pace[i] = lp.nw + lp.avg * (i - last);
  }
  const labels = Array.from({ length: slots }, (_, i) => {
    const { year, month } = fromYm(start + i);
    // 1월마다 연도, 맨 앞은 다음 1월과 4칸 이상 떨어질 때만 (글자가 겹치지 않게)
    if (month === 1) return `${String(year).slice(2)}년`;
    return i === 0 && month <= 9 ? `${String(year).slice(2)}.${month}` : '';
  });
  const chart = lineChart({
    slots, height: 170, showMax: false, tips: true, yMin: Math.min(...all.map((f) => f.netWorth)) * 0.9, labels,
    series: [
      { values: actual, color: 'var(--primary)', area: true, width: 2.4 },
      { values: path, color: 'var(--grey-400)', dashed: true, width: 1.6 },
      { values: pace, color: 'var(--primary)', dashed: true, width: 1.4 },
    ],
    guides: [{ v: lp.goal, label: `목표 ${won(lp.goal)}`, color: 'var(--grey-500)' }],
  });
  const behind = !lp.done && lp.projected < lp.goal;
  const say = lp.done ? '🎉 목표를 이미 넘었어요'
    : behind ? `지금 페이스면 ${lp.end.year}년 ${lp.end.month}월에 ${won(lp.projected)}, 목표보다 ${won(lp.goal - lp.projected)} 모자라요. 월 ${won(lp.need - lp.avg)} 더 모으면 돼요`
      : `지금 페이스면 ${lp.reachAt.year}년 ${lp.reachAt.month}월에 도착해요`;
  const row = (name, sub, v) => `<li><span class="n">${name}${sub ? `<small>${sub}</small>` : ''}</span><b>${v}</b></li>`;
  const body = `
    <div class="bar-row" style="margin-top:0"><span>지금 ${won(lp.nw)} / 목표 ${won(lp.goal)}</span><b>${pct(lp.nw, lp.goal)}%</b></div>
    <div class="bar"><i style="width:${Math.min(100, pct(lp.nw, lp.goal))}%"></i></div>
    <div style="margin:12px -4px 0">${chart}</div>
    <div class="legend"><span><i class="lsq" style="background:var(--primary)"></i>순자산</span><span><i class="ldash"></i>목표 경로</span><span><i class="ldash primary"></i>지금 페이스</span></div>
    <ul class="nums nums-sub" style="margin-top:12px">
      ${row('지금 페이스', '최근 1년 한 달 평균 총 모은 돈', `월 ${signed(lp.avg)}`)}
      ${lp.need ? row('목표까지 가려면', `${lp.end.year}년 ${lp.end.month}월까지 ${lp.monthsLeft}개월`, `월 ${won(lp.need)}`) : ''}
      ${row(`${lp.end.year}년 ${lp.end.month}월 예상`, '지금 페이스로 가면', won(lp.projected))}
    </ul>
    <p class="say-box">${say}</p>
    ${lp.milestones.length || lp.ahead.length ? `<p class="grp" style="margin-top:18px">이정표</p><ul class="nums nums-sub" style="margin-top:4px">
      ${lp.milestones.map((m) => row(`${won(m.amount)} ✓`, m.at ? `${m.at.year}년 ${m.at.month}월에 넘었어요` : '', '')).join('')}
      ${lp.ahead.map((m) => row(won(m.amount), m.at ? `지금 페이스면 ${m.at.year}년 ${m.at.month}월` : '', `${won(m.left)} 남음`)).join('')}
    </ul>` : ''}
    ${yearsList(state, all)}`;
  return fold({ title: `📈 ${lp.end.year}년 ${won(lp.goal)}까지`, sum: lp.done ? '달성!' : `${pct(lp.nw, lp.goal)}% · ${won(lp.left)} 남음` }, body);
}
