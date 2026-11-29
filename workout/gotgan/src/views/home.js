// 홈 = 한 해의 내용. 달 내용(돌아보기·리포트)은 상세 탭에
// ① 순자산 ② 올해 총 모은 돈(목표 진행) ③ 펼치기: 연간 추이 · 장기 목표 · 지금 자산 · 대출
import { monthFlow, allMonths } from '../flow.js';
import { yearPace, paceText, longPace } from '../insights.js';
import { won, signed, pct, esc } from '../fmt.js';
import { ICONS, fold } from '../ui.js';
import { donut } from '../chart.js';
import { trendFold } from './trend.js';
import { CAT_COLOR, CAT_NAME } from '../flow.js';

function inputCheck(f) {
  if (!f.missing.length) return '';
  const total = f.accounts.length + f.side.length + f.missing.length;
  return `<div class="status"><span>✍️ <b>${f.month}월</b> ${total}개 중 ${total - f.missing.length}개 입력됨 · ${f.missing.map((m) => esc(m.sub)).slice(0, 3).join(', ')}${f.missing.length > 3 ? ` 외 ${f.missing.length - 3}개` : ''} 남음</span></div>`;
}

function worthCard(state, f, p) {
  return `<section class="card">
    <div class="card-head"><span class="label">순자산</span><span>${f.month}월 기준</span></div>
    <div class="big">${won(f.netWorth)}</div>
    <div class="sub-line">${f.netChange != null ? `지난달보다 <b class="${f.netChange >= 0 ? 'up' : 'down'}">${signed(f.netChange)}</b>` : '기록 첫 달'}</div>
    <div class="pair">
      <div><span>가용자산</span><b>${won(f.liquid.bal)}</b></div>
      <div><span>장기자산</span><b>${won(f.locked.bal)}</b></div>
    </div>
  </section>`;
}

// 용어는 네 개로만: 모은 돈(납입) · 투자 수익 · 쓴 돈 · 총 모은 돈(순자산이 늘어난 만큼 = 모은 돈 + 투자 수익 − 쓴 돈)
// 순자산 카드와 같은 레벨: 라벨 · 큰 숫자 · 사실 한 줄. 막대는 목표 진행 하나(단색), 구성은 단어 + 숫자 줄, 인사이트는 맨 아래 상자
function yearCard(state, f, p) {
  if (!p) return '';
  const { months } = state.model;
  const goal = p.goal;
  const flows = p.series.map((x) => monthFlow(months, x.k));
  const sum = (g) => flows.reduce((t, x) => t + g(x), 0);
  const dep = sum((x) => x.deposit);
  const spent = sum((x) => x.spent);
  const gain = sum((x) => x.profit);
  const row = (color, name, value, vcls = '') => `<li><span class="sw" style="background:${color}"></span><span class="n">${name}</span><b class="${vcls}">${value}</b></li>`;
  return `<section class="card">
    <div class="card-head"><span class="label">${f.year}년 총 모은 돈</span>${goal ? `<span>목표 ${won(goal)} · <b class="pct">${pct(p.saved, goal)}%</b></span>` : ''}</div>
    <div class="big">${won(p.saved)}</div>
    ${goal ? `<div class="sub-line">${p.saved >= goal ? '목표를 넘었어요' : `목표까지 <b>${won(p.left)}</b>`}</div>
      <div class="gbar"><i style="width:${Math.max(0, Math.min(100, pct(p.saved, goal)))}%"></i></div>` : ''}
    <ul class="glegend">
      ${row('var(--c-save)', '모은 돈', won(dep))}
      ${row('var(--c-stock)', '투자 수익', gain ? signed(gain) : '0', gain > 0 ? 'up' : gain < 0 ? 'down' : '')}
      ${row('var(--down)', '쓴 돈', spent ? `−${won(spent)}` : '0', spent ? 'down' : '')}
    </ul>
    ${goal ? `<p class="say-box">${p.saved >= goal ? '🎉' : '🗓️'} ${paceText(p)}</p>` : ''}
  </section>`;
}

function longCard(state, f) {
  const lp = longPace(state.model.months, state.model.settings, f.k);
  if (!lp) return '';
  const body = `<div class="bar"><i style="width:${Math.min(100, pct(lp.nw, lp.goal))}%"></i></div>
    <ul class="rows" style="margin-top:10px">
      <li><span class="name">지금 페이스<small>최근 1년 월평균 ${signed(lp.avg)}</small></span><span class="amt">${lp.done ? '달성!' : lp.reachAt ? `${lp.reachAt.year}년 ${lp.reachAt.month}월` : '—'}</span></li>
      ${lp.need ? `<li><span class="name">${lp.end.year}년 ${lp.end.month}월까지 가려면<small>남은 ${lp.monthsLeft}개월</small></span><span class="amt">월 ${won(lp.need)}</span></li>` : ''}
      ${lp.done ? '' : `<li><span class="name">다음 이정표 ${won(lp.next)}</span><span class="amt">${won(lp.next - lp.nw)} 남음</span></li>`}
    </ul>`;
  return fold({ title: `🏔️ ${lp.end.year}년 ${won(lp.goal)}`, sum: lp.done ? '달성!' : `${pct(lp.nw, lp.goal)}% · ${won(lp.left)} 남음` }, body);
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
    <div class="seg"><button data-action="asset-view" data-view="all" aria-pressed="${!noHouse}">전체</button><button data-action="asset-view" data-view="nohouse" aria-pressed="${noHouse}">집 빼고</button></div>
    <div class="donut-wrap">${donut(parts, { center: won(total), sub: noHouse ? '집 빼고' : '순자산' })}</div>
    <ul class="akinds">${list}</ul>`;
  return fold({ title: '💰 지금 자산', sum: won(f.netWorth) }, body);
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
    ${loanRates.length ? `<p class="grp">금리 히스토리</p><ul class="rows">${loanRates.map((r) => `<li><span class="name">${esc(r.start)} ~ ${r.end ? esc(r.end) : '현재'}</span><span class="amt">${r.rate}%</span></li>`).join('')}</ul>` : ''}`;
  return fold({ title: `🏦 대출${settings.bank ? ` <small class="fold-sub">${esc(settings.bank)} 주담대</small>` : ''}`, sum: `${won(f.loanBal)}${total ? ` · ${(paid / total * 100).toFixed(1)}% 갚음` : ''}` }, body);
}

export function renderHome(state) {
  const latest = allMonths(state.model.months).at(-1);
  const f = monthFlow(state.model.months, latest);
  const p = yearPace(state.model.months, f.year, state.model.settings, latest);
  // 보는 카드 → 펼치기 → 이동하기 순서 (섞이지 않게)
  return `${inputCheck(f)}${worthCard(state, f, p)}${yearCard(state, f, p)}${trendFold(state)}${longCard(state, f)}${assetsFold(state, f)}${loanCard(state, f)}`;
}
