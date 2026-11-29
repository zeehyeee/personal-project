// 연간 추이 (홈의 펼치기): 순자산 선(1년 / 전체) · 최고·최저·늘어난 만큼 · 연도별 총 모은 돈
import { monthFlow, allMonths } from '../flow.js';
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
