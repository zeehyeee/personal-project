// 홈 = 한 해의 내용. 달 내용(돌아보기·리포트)은 상세 탭에
// ① 순자산 ② 올해 총 모은 돈(목표 진행) ③ 펼치기: 장기 목표 트래킹(연간 추이) · 지금 자산 · 대출
import { monthFlow, allMonths, reasonOf } from '../flow.js';
import { yearPace, paceText, longPace } from '../insights.js';
import { won, signed, pct, esc, bigWon } from '../fmt.js';
import { ICONS, fold, acorn, accName, whoTag } from '../ui.js';
import { donut } from '../chart.js';
import { goalFold } from './trend.js';
import { CAT_COLOR, CAT_NAME } from '../flow.js';

function inputCheck(f) {
  if (!f.missing.length) return '';
  const total = f.accounts.length + f.side.length + f.missing.length;
  return `<div class="status"><span>✍️ <b>${f.month}월</b> ${total}개 중 ${total - f.missing.length}개 입력됨 · ${f.missing.map((m) => esc(m.sub)).slice(0, 3).join(', ')}${f.missing.length > 3 ? ` 외 ${f.missing.length - 3}개` : ''} 남음</span></div>`;
}

// 다람쥐 말풍선: 숫자는 카드가 말하고, 말풍선은 기분만 (숫자 반복 없이)
function petLine(f) {
  if (f.netChange == null) return '곳간 열었어요';
  if (f.netChange >= 3e6) return '도토리 가득!';
  if (f.netChange > 0) return '도토리 주데염';
  return '이번 달은 쉬어가요';
}

// 순자산 = 히어로: 곳간 색 바탕 + 다람쥐. 라벨 · 큰 숫자 · 지난달 대비 · 가용/장기
// 밖에서 볼 때 숫자 가리기: 카드를 한 번 누르면 보이고, 다시 누르거나 앱을 떠나면 다시 가린다
const hidden = (state, id) => !state.reveal?.[id];
const peek = (state, id) => (hidden(state, id) ? '<span class="peek-hint">눌러서 보기</span>' : '');
const veil = (state, id) => `data-action="reveal" data-card="${id}"${hidden(state, id) ? ' data-masked' : ''}`;

function worthCard(state, f) {
  return `<section class="card hero masker" ${veil(state, 'worth')}>
    <div class="hero-top">
      <div class="hero-main">
        <div class="eyebrow">순자산 <span>${f.month}월 기준</span>${peek(state, 'worth')}</div>
        <div class="big mask">${bigWon(won(f.netWorth))}</div>
        ${f.netChange != null ? `<span class="chg mask ${f.netChange >= 0 ? 'up' : 'down'}">${f.netChange >= 0 ? '▲' : '▼'} 지난달보다 ${won(Math.abs(f.netChange))}</span>` : '<span class="chg">기록 첫 달</span>'}
      </div>
      <div class="pet"><span class="bubble">${petLine(f)}</span><span class="pet-face" aria-hidden="true">🐿️</span></div>
    </div>
    <div class="pair">
      <div><span>가용 자산</span><b class="mask">${won(f.liquid.bal)}</b></div>
      <div><span>장기 자산</span><b class="mask">${won(f.locked.bal)}</b></div>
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
  // 세 줄은 누르면 펼쳐져서 어느 계좌(쓴 돈은 어느 달·사유)에서 생겼는지 보여준다. 가려져 있을 땐 펼치지 않는다
  const masked = hidden(state, 'year');
  const acc = new Map();
  const outs = [];
  for (const x of flows) {
    for (const a of x.accounts) {
      if (a.cat === 'loan') continue;
      const grownA = x.hasPrev ? (a.d ?? a.saved) : a.saved;
      const t = acc.get(a.key) || { a, dep: 0, gain: 0 };
      t.dep += a.dep;
      t.gain += grownA - a.dep + a.spent;
      acc.set(a.key, t);
      if (a.spent > 0) outs.push({ x, a });
    }
  }
  const list = [...acc.values()];
  const line = (a, v) => `<li><span class="nm">${esc(accName(a))}${whoTag(a.who)}</span><span>${v}</span></li>`;
  const detail = {
    dep: list.filter((t) => t.dep).sort((p, q) => q.dep - p.dep).map((t) => line(t.a, won(t.dep))),
    gain: list.filter((t) => Math.abs(t.gain) >= 1e4).sort((p, q) => p.gain - q.gain).map((t) => line(t.a, signed(t.gain))),
    spent: outs.sort((p, q) => q.x.k - p.x.k).map(({ x, a }) => { const why = reasonOf(state.model.memos || {}, x, a); return `<li><span class="nm">${x.month}월 ${esc(accName(a))}${why ? `<small>${esc(why)}</small>` : ''}</span><span>−${won(a.spent)}</span></li>`; }),
  };
  const row = (color, name, value, vcls = '', id = '') => {
    const head = `<span class="sw" style="background:${color}"></span><span class="n">${name}</span><b class="mask ${vcls}">${value}</b>`;
    if (masked || !detail[id]?.length) return `<li><div class="yd-row">${head}</div></li>`;
    return `<li><details class="yd"><summary class="yd-row">${head}<span class="chev">${ICONS.down}</span></summary><ul class="yd-list">${detail[id].join('')}</ul></details></li>`;
  };
  const done = goal && p.saved >= goal;
  const fill = goal ? Math.max(0, Math.min(100, pct(p.saved, goal))) : 0;
  return `<section class="card masker" ${veil(state, 'year')}>
    <div class="eyebrow">${f.year}년 총 모은 돈${goal && !hidden(state, 'year') ? ` <span>목표 ${won(goal)}</span>` : ''}${peek(state, 'year')}</div>
    <div class="big"><span class="mask">${bigWon(won(p.saved))}</span>${goal ? `<span class="big-pct mask">${pct(p.saved, goal)}%</span>` : ''}</div>
    ${goal ? `<div class="track${done ? ' done' : ''}"><i style="width:${fill}%"><span class="runner">${acorn('full')}</span></i><span class="flag" aria-hidden="true">🏆</span></div>
      <div class="track-cap"><span class="mask">${done ? '목표를 넘었어요' : `목표까지 <b>${won(p.left)}</b>`}</span></div>` : ''}
    <ul class="glegend">
      ${row('var(--c-save)', '모은 돈', won(dep), '', 'dep')}
      ${row('var(--c-stock)', '투자 수익', gain ? signed(gain) : '0', gain > 0 ? 'up' : gain < 0 ? 'down' : '', 'gain')}
      ${row('var(--down)', '쓴 돈', spent ? `−${won(spent)}` : '0', spent ? 'down' : '', 'spent')}
    </ul>
    ${goal ? `<p class="say-box"><span class="mask">${paceText(p)}</span></p>` : ''}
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
