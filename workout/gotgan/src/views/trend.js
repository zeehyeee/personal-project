// 추이 = "길게 보면 잘 늘고 있나": 순자산 선(기간 칩) → 월평균 페이스 → 연도별 비교 → 기록
// 홈(지금·올해)·상세(그 달)와 겹치는 자산 구성·달별 막대는 두지 않는다
import { monthFlow, allMonths } from '../flow.js';
import { won, signed, pct } from '../fmt.js';
import { lineChart } from '../chart.js';

export const RANGES = [['6m', '6개월', 6], ['1y', '1년', 12], ['all', '전체', Infinity]];
const short = (f, i) => (f.month === 1 || i === 0 ? `${String(f.year).slice(2)}.${f.month}` : String(f.month));
const avg = (list, g) => (list.length ? list.reduce((t, x) => t + g(x), 0) / list.length : null);

function worthCard(state, flows) {
  const last = flows.at(-1);
  const first = flows[0];
  const step = Math.ceil(flows.length / 12);
  const chart = lineChart({
    slots: flows.length, height: 170, showMax: false, tips: true,
    labels: flows.map((f, i) => (i % step === 0 || i === flows.length - 1 ? short(f, i) : '')),
    series: [{ values: flows.map((f) => f.netWorth), color: 'var(--primary)', area: true, dots: flows.length <= 24 }],
  });
  const hi = flows.reduce((b, f) => (f.netWorth > b.netWorth ? f : b), first);
  const lo = flows.reduce((b, f) => (f.netWorth < b.netWorth ? f : b), first);
  const change = last.netWorth - first.netWorth;
  return `<section class="card">
    <div class="card-head"><span class="label">순자산</span><span>${last.year}년 ${last.month}월</span></div>
    <div class="big">${won(last.netWorth)}</div>
    <div class="sub-line">${flows.length > 1 ? `${flows.length - 1}개월 동안 <b class="${change >= 0 ? 'up' : 'down'}">${signed(change)}</b>` : '기록 첫 달'}</div>
    <div style="margin:10px -4px 0">${chart}</div>
    <div class="metrics">
      <div><div class="mval">${won(hi.netWorth)}</div><span class="mlabel">최고 · ${hi.year % 100}.${hi.month}</span></div>
      <div><div class="mval">${won(lo.netWorth)}</div><span class="mlabel">최저 · ${lo.year % 100}.${lo.month}</span></div>
      <div><div class="mval ${change >= 0 ? 'up' : 'down'}">${signed(change)}</div><span class="mlabel">늘어난 만큼</span></div>
    </div>
  </section>`;
}

// 월평균 총 모은 돈: 최근 3·6·12개월. 빨라지고 있나 느려지고 있나
function paceCard(all) {
  const done = all.filter((f) => f.hasPrev && !f.missing.length);
  if (done.length < 2) return '';
  const windows = [3, 6, 12].filter((n) => n <= Math.max(3, done.length)).map((n) => ({ n: Math.min(n, done.length), v: avg(done.slice(-n), (f) => f.grown) }));
  const short3 = windows[0];
  const long = windows.at(-1);
  let say = '';
  if (long.n > short3.n && Math.abs(short3.v - long.v) >= Math.max(100000, Math.abs(long.v) * 0.15)) {
    say = short3.v > long.v ? `최근 ${short3.n}개월이 ${long.n}개월 평균보다 월 ${won(short3.v - long.v)} 더 모으고 있어요` : `최근 ${short3.n}개월이 ${long.n}개월 평균보다 월 ${won(long.v - short3.v)} 덜 모으고 있어요`;
  }
  return `<div class="grp-head"><b>월평균 페이스</b><span class="muted">한 달에 총 모은 돈</span></div>
    <section class="card">
      <ul class="nums" style="margin-top:0;border-top:0">${windows.map((w) => `<li><span class="n">최근 ${w.n}개월</span><b class="${w.v < 0 ? 'down' : ''}">${signed(w.v)}</b></li>`).join('')}</ul>
      ${say ? `<p class="say-box">${say}</p>` : ''}
    </section>`;
}

// 연도별: 모은 돈 · 투자 수익 · 쓴 돈 · 총 모은 돈 (올해는 목표 대비)
function yearsCard(state, all) {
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
  return `<div class="grp-head"><b>연도별</b><span class="muted">총 모은 돈</span></div><section class="card list-card"><ul class="yrows">${rows}</ul></section>`;
}

function recordsCard(all) {
  const withPrev = all.filter((f) => f.hasPrev);
  if (!withPrev.length) return '';
  const best = withPrev.reduce((b, f) => (f.grown > b.grown ? f : b));
  const high = all.reduce((b, f) => (f.netWorth > b.netWorth ? f : b));
  const spentMax = withPrev.reduce((b, f) => (f.spent > b.spent ? f : b));
  const gain = withPrev.reduce((t, f) => t + f.profit, 0);
  const row = (name, when, v, cls = '') => `<li><span class="name">${name}<small>${when}</small></span><span class="amt ${cls}">${v}</span></li>`;
  return `<div class="grp-head"><b>기록</b><span class="muted">처음 기록부터</span></div>
    <section class="card list-card"><ul class="rows records">
      ${row('순자산 최고', `${high.year}년 ${high.month}월`, won(high.netWorth))}
      ${row('가장 많이 모은 달', `${best.year}년 ${best.month}월`, signed(best.grown))}
      ${spentMax.spent ? row('가장 많이 쓴 달', `${spentMax.year}년 ${spentMax.month}월`, `−${won(spentMax.spent)}`, 'down') : ''}
      ${row('지금까지 투자 수익', `${all[0].year}년 ${all[0].month}월부터`, signed(gain), gain >= 0 ? 'up' : 'down')}
    </ul></section>`;
}

export function renderTrend(state) {
  const { months } = state.model;
  const ks = allMonths(months);
  const all = ks.map((k) => monthFlow(months, k));
  const n = RANGES.find((r) => r[0] === state.trendRange)[2];
  const flows = all.slice(-Math.min(n, all.length));
  return `
    <div class="chips-row">${RANGES.map(([id, name]) => `<button class="chip-btn" data-action="range" data-range="${id}" aria-pressed="${state.trendRange === id}">${name}</button>`).join('')}</div>
    ${worthCard(state, flows)}
    ${paceCard(all)}
    ${yearsCard(state, all)}
    ${recordsCard(all)}`;
}
