// 홈 = 한 해의 내용. 달 내용(돌아보기·리포트)은 상세 탭에
// ① 순자산 ② 올해 총 모은 돈(목표 진행) ③ 펼치기: 장기 목표 트래킹(연간 추이) · 지금 자산 · 대출
import { monthFlow, allMonths } from '../flow.js';
import { yearPace, paceText, longPace } from '../insights.js';
import { won, signed, pct, esc, bigWon } from '../fmt.js';
import { ICONS, fold, acorn } from '../ui.js';
import { donut, lineChart } from '../chart.js';
import { goalFold } from './trend.js';
import { CAT_COLOR, CAT_NAME } from '../flow.js';

function inputCheck(f) {
  if (!f.missing.length) return '';
  const total = f.accounts.length + f.side.length + f.missing.length;
  return `<div class="status"><span>✍️ <b>${f.month}월</b> ${total}개 중 ${total - f.missing.length}개 입력됨 · ${f.missing.map((m) => esc(m.sub)).slice(0, 3).join(', ')}${f.missing.length > 3 ? ` 외 ${f.missing.length - 3}개` : ''} 남음</span></div>`;
}

// 다람쥐 말풍선: 그달 모은 돈(내가 한 것)으로 칭찬. 순자산 변화는 카드 숫자가 말한다
function petLine(f) {
  if (f.deposit > 0) return `이번 달도 ${won(f.deposit)} 모았어요`;
  return '이번 달은 쉬어가요';
}

// 순자산 = 히어로: 곳간 색 바탕 + 다람쥐. 라벨 · 큰 숫자 · 지난달 대비 · 가용/장기
function worthCard(state, f) {
  return `<section class="card hero">
    <div class="hero-top">
      <div class="hero-main">
        <div class="eyebrow">순자산 <span>${f.month}월 기준</span></div>
        <div class="big">${bigWon(won(f.netWorth))}</div>
        ${f.netChange != null ? `<span class="chg ${f.netChange >= 0 ? 'up' : 'down'}">${f.netChange >= 0 ? '▲' : '▼'} 지난달보다 ${won(Math.abs(f.netChange))}</span>` : '<span class="chg">기록 첫 달</span>'}
      </div>
      <div class="pet"><span class="bubble">${petLine(f)}</span><span class="pet-face" aria-hidden="true">🐿️</span></div>
    </div>
    <div class="pair">
      <div><span>가용자산</span><b>${won(f.liquid.bal)}</b></div>
      <div><span>장기자산</span><b>${won(f.locked.bal)}</b></div>
    </div>
  </section>`;
}

// 올해 카드 = "내가 한 것"이 먼저 보이게. 연 목표는 모은 돈(넣은 돈) 기준
// 누적 선 셋: 모은 돈(굵은 주황, 내려가지 않는다) · 저축 = 모은 돈 − 쓴 돈(얇은 주황) · 총 모은 돈(회색 점선, 투자 포함)
// 아래 줄은 선 순서 그대로: 모은 돈 − 쓴 돈 = 저축 ± 투자 수익 = 총 모은 돈
function yearCard(state, f, p) {
  if (!p) return '';
  const { settings } = state.model;
  const goal = p.goal;
  const done = goal && p.saved >= goal;
  const fill = goal ? Math.max(0, Math.min(100, pct(p.saved, goal))) : 0;
  const slots = Array.from({ length: 12 }, (_, i) => p.series.find((x) => x.month === i + 1) || null);
  const chart = lineChart({
    slots: 12, height: 170, yMin: 0, showMax: false, tips: true,
    labels: Array.from({ length: 12 }, (_, i) => ([0, 5, 11].includes(i) || i + 1 === p.last ? `${i + 1}월` : '')),
    series: [
      { values: slots.map((x) => x?.cum ?? null), color: 'var(--primary)', area: true, width: 2.6, dots: true },
      { values: slots.map((x) => x?.cumSave ?? null), color: 'var(--primary)', width: 1.4 },
      { values: slots.map((x) => x?.cumGrown ?? null), color: 'var(--grey-400)', width: 1.6, dashed: true },
    ],
    guides: goal ? [{ v: goal, label: `목표 ${won(goal)}`, color: 'var(--grey-500)' }] : [],
  });
  const gain = p.grown - (p.saved - p.spent);
  const line = (cls, name, value, sub = '') => `<li class="${cls}"><span class="ln"></span><span class="n">${name}${sub ? `<small>${sub}</small>` : ''}</span><b>${value}</b></li>`;
  // 월 목표 도토리: 달마다 모은 돈이 monthGoal 이상이면 채운 도토리
  let acorns = '';
  if (settings.monthGoal) {
    const met = p.series.filter((x) => x.met).length;
    let run = 0;
    for (const x of [...p.series].reverse()) { if (!x.met) break; run += 1; }
    acorns = `<div class="acorns"><div class="acorn-row">${slots.map((x) => acorn(x == null ? 'none' : x.met ? 'full' : 'empty')).join('')}</div>
      <p>월 목표 ${won(settings.monthGoal)} 이상 모은 달 <b>${met}번</b>${run >= 2 ? ` · 지금 <b>${run}달 연속</b>` : ''}</p></div>`;
  }
  return `<section class="card">
    <div class="eyebrow">${f.year}년 모은 돈${goal ? ` <span>목표 ${won(goal)}</span>` : ''}</div>
    <div class="big">${bigWon(won(p.saved))}${goal ? `<span class="big-pct">${pct(p.saved, goal)}%</span>` : ''}</div>
    ${goal ? `<div class="track${done ? ' done' : ''}"><i style="width:${fill}%"><span class="runner">${acorn('full')}</span></i><span class="flag" aria-hidden="true">🏆</span></div>
      <div class="track-cap"><span>${done ? '목표를 넘었어요' : `목표까지 <b>${won(p.left)}</b>`}</span></div>` : ''}
    ${acorns}
    <div class="ycum">${chart}</div>
    <ul class="ladder">
      ${line('l-dep', '모은 돈', won(p.saved), '매달 넣은 돈')}
      ${line('l-gap', '쓴 돈', p.spent ? `−${won(p.spent)}` : '0')}
      ${line('l-save', '저축', won(p.saved - p.spent), '모은 돈 − 쓴 돈')}
      ${line('l-gap', '투자 수익', gain ? signed(gain) : '0', '평가 변동 · 팔기 전까지는 확정 아니에요')}
      ${line('l-all', '총 모은 돈', won(p.grown), '순자산이 늘어난 만큼')}
    </ul>
    ${goal ? `<p class="say-box">${paceText(p)}</p>` : ''}
  </section>`;
}

// 지금 자산: 순자산을 종류별로 (원형 그래프 + 계좌별 금액). 주택이 커서 "집 빼고"로도 볼 수 있다
const KINDS = ['save', 'stock', 'pension', 'house'];
function assetsFold(state, f) {
  const noHouse = state.assetView === 'nohouse';
  const kinds = KINDS.filter((c) => !(noHouse && c === 'house'));
  const accs = f.accounts.filter((a) => kinds.includes(a.cat));
  const parts = kinds.map((c) => ({ c, v: accs.filter((a) => a.cat === c).reduce((t, a) => t + a.bal, 0), color: CAT_COLOR[c] })).filter((x) => x.v > 0);
  const total = parts.reduce((t, x) => t + x.v, 0) || 1;
  const list = parts.map((x) => {
    const rows = accs.filter((a) => a.cat === x.c).sort((a, b) => b.bal - a.bal);
    return `<li class="akind"><div class="akind-head"><span class="sw" style="background:${x.color}"></span><b>${CAT_NAME[x.c]}</b><span class="apct">${pct(x.v, total)}%</span><b class="aamt">${won(x.v)}</b></div>
      ${rows.length > 1 || rows[0]?.sub !== CAT_NAME[x.c] ? `<ul class="asub">${rows.map((a) => `<li><span>${esc(a.sub)}</span><span>${won(a.bal)}</span></li>`).join('')}</ul>` : ''}</li>`;
  }).join('');
  const body = `
    <div class="seg"><button data-action="asset-view" data-view="all" aria-pressed="${!noHouse}">전체</button><button data-action="asset-view" data-view="nohouse" aria-pressed="${noHouse}">집 제외</button></div>
    <div class="donut-wrap">${donut(parts, { center: won(total), sub: noHouse ? '집 제외' : '순자산' })}</div>
    <ul class="akinds">${list}</ul>`;
  return fold({ title: '💰 자산', sum: won(f.netWorth) }, body);
}

function loanCard(state, f) {
  if (f.loanBal == null) return '';
  const { settings, loanRates, months } = state.model;
  const total = settings.totalLoan;
  const paid = total ? total - f.loanBal : null;
  const house = f.accounts.filter((a) => a.cat === 'house').reduce((t, a) => t + a.bal, 0);
  const down = settings.buyPrice && total ? Math.max(0, settings.buyPrice - total) : null;
  const rate = (loanRates.find((r) => !r.end) || loanRates.at(-1))?.rate;
  let period = '';
  if (settings.loanStart) {
    const [y, m] = settings.loanStart.split('-').map(Number);
    const now = new Date();
    const n = (now.getFullYear() - y) * 12 + now.getMonth() + 1 - m;
    if (n >= 0) period = `${Math.floor(n / 12)}년 ${n % 12}개월째`;
  }
  const cell = (label, value) => `<div class="lcell"><span>${label}</span><b>${value}</b></div>`;
  const prevLoan = months.get(f.k - 1) ? monthFlow(months, f.k - 1).loanBal : null;
  const body = `
    ${total ? `<div class="bar-row" style="margin-top:0"><span>갚은 원금 ${won(paid)} / ${won(total)}</span><b>${(paid / total * 100).toFixed(1)}%</b></div>
      <div class="bar"><i style="width:${Math.max(0.6, pct(paid, total))}%;background:var(--c-house)"></i></div>` : ''}
    <div class="lgrid">
      ${cell('주택 구입가', settings.buyPrice ? won(settings.buyPrice) : '—')}
      ${cell('현재 금리', rate != null ? `${rate}%` : '—')}
      ${cell('월 원리금', settings.monthlyTotal ? `${Number(settings.monthlyTotal).toLocaleString('ko-KR')}원` : '—')}
      ${cell('월 원금', settings.monthlyPrincipal ? `약 ${Number(settings.monthlyPrincipal).toLocaleString('ko-KR')}원` : '—')}
    </div>
    <div class="lgrid">
      ${cell('초기 낸 돈', down != null ? won(down) : '—')}
      ${cell('현재 낸 돈', `${won(house)}${paid > 0 ? ` <small class="up">(+${won(paid)})</small>` : ''}`)}
      ${cell('초기 대출원금', total ? won(total) : '—')}
      ${cell('현재 대출원금', `${won(f.loanBal)}${prevLoan != null && prevLoan !== f.loanBal ? ` <small class="up">▼ ${won(prevLoan - f.loanBal)}</small>` : ''}`)}
      ${cell('만기일', settings.loanEndDate || '—')}
      ${cell('유지 기간', period || '—')}
    </div>
    ${loanRates.length ? `<p class="grp rate-title">금리 히스토리</p><ul class="rows rate-hist">${loanRates.map((r) => `<li><span class="name">${esc(r.start)} ~ ${r.end ? esc(r.end) : '현재'}</span><span class="amt">${r.rate}%</span></li>`).join('')}</ul>` : ''}`;
  return fold({ title: `🏦 대출${settings.bank ? ` <small class="fold-sub">${esc(settings.bank)} 주담대</small>` : ''}`, sum: won(f.loanBal) }, body);
}

export function renderHome(state) {
  const latest = allMonths(state.model.months).at(-1);
  const f = monthFlow(state.model.months, latest);
  const p = yearPace(state.model.months, f.year, state.model.settings, latest);
  // 보는 카드 → 펼치기 → 이동하기 순서 (섞이지 않게)
  return `${inputCheck(f)}${worthCard(state, f)}${yearCard(state, f, p)}${goalFold(state)}${assetsFold(state, f)}${loanCard(state, f)}`;
}
