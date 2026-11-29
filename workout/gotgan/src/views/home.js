// 홈: 기존 곳간처럼 숫자와 표 먼저. 카드 하나에 질문 하나
// ① 순자산 얼마? ② 올해 목표까지 얼마? (월별 누적 표) ③ 이번 달은? ④ 2030년까지 ⑤ 대출 ⑥ 리포트
// 모은 돈 = 순자산이 늘어난 만큼 (쓴 돈이 자연히 빠진다)
import { monthFlow, allMonths, issueOf, emojiFor } from '../flow.js';
import { yearPace, paceText, longPace } from '../insights.js';
import { won, signed, pct, esc } from '../fmt.js';
import { ICONS, fold } from '../ui.js';

function inputCheck(f) {
  if (!f.missing.length) return '';
  const total = f.accounts.length + f.side.length + f.missing.length;
  return `<div class="status"><span>✍️ <b>${f.month}월</b> ${total}개 중 ${total - f.missing.length}개 입력됨 · ${f.missing.map((m) => esc(m.sub)).slice(0, 3).join(', ')}${f.missing.length > 3 ? ` 외 ${f.missing.length - 3}개` : ''} 남음</span></div>`;
}

function worthCard(state, f, p) {
  return `<section class="card">
    <div class="label">순자산</div>
    <div class="big">${won(f.netWorth)}</div>
    <div class="sub-line">${f.netChange != null ? `지난달보다 <b class="${f.netChange >= 0 ? 'up' : 'down'}">${signed(f.netChange)}</b>` : '기록 첫 달'}${p ? ` · 올해 <b class="${p.saved >= 0 ? 'up' : 'down'}">${signed(p.saved)}</b>` : ''}</div>
    <div class="pair">
      <div><span>가용자산</span><b>${won(f.liquid.bal)}</b></div>
      <div><span>장기자산</span><b>${won(f.locked.bal)}</b></div>
    </div>
  </section>`;
}

// 용어는 네 개로만: 모은 돈(납입) · 투자 수익 · 쓴 돈 · 총 모은 돈(순자산이 늘어난 만큼 = 모은 돈 + 투자 수익 − 쓴 돈)
// 막대 하나: 초록 = 모은 돈 중 남은 것, 주황 = 투자 수익, 빨간 빗금 = 쓴 돈(덜 찬 만큼), 회색 = 남은 금액
function goalBar(dep, gain, spent, total, goal) {
  const plus = Math.max(0, gain);
  const loss = Math.max(0, -gain);
  const kept = Math.max(0, total - plus);
  const scale = Math.max(goal || 0, dep + plus, total, 1);
  const w = (v) => `${Math.max(0, (v / scale) * 100)}%`;
  return `<div class="gbar"><i class="kept" style="width:${w(kept)}"></i><i class="inv" style="width:${w(plus)}"></i><i class="leak" style="width:${w(spent)}"></i><i class="loss" style="width:${w(loss)}"></i></div>
    ${goal ? `<div class="gscale"><span>0</span><span>목표 ${won(goal)}</span></div>` : ''}`;
}

function yearCard(state, f, p) {
  if (!p) return '';
  const { months, memos } = state.model;
  const goal = p.goal;
  const flows = p.series.map((x) => monthFlow(months, x.k));
  const sum = (g) => flows.reduce((t, x) => t + g(x), 0);
  const dep = sum((x) => x.deposit);
  const spent = sum((x) => x.spent);
  const gain = sum((x) => x.profit);
  const row = (cls, name, value, vcls = '') => `<li><span class="sw ${cls}"></span><span class="n">${name}</span><b class="${vcls}">${value}</b></li>`;
  const months12 = [];
  const byMonth = new Map(flows.map((x) => [x.month, x]));
  for (let m = 1; m <= 12; m++) {
    const x = byMonth.get(m);
    if (!x) { months12.push(`<li class="mrow future"><span>${m}월</span><span>—</span><span>—</span><span>—</span><span>—</span></li>`); continue; }
    const memo = issueOf(memos, x);
    months12.push(`<li class="mrow" data-action="open-month" data-k="${x.k}"><span>${m}월${memo ? ` ${emojiFor(memo)}` : ''}${x.missing.length ? '<small>입력 중</small>' : ''}</span>
      <span>${won(x.deposit)}</span><span class="${x.profit > 0 ? 'up' : x.profit < 0 ? 'down' : 'dim'}">${x.profit ? signed(x.profit) : '0'}</span>
      <span class="${x.spent ? 'down' : 'dim'}">${x.spent ? `−${won(x.spent)}` : '0'}</span><b class="${x.grown < 0 ? 'down' : ''}">${signed(x.grown)}</b></li>`);
  }
  return `<section class="card">
    <div class="card-head"><h2>${f.year}년 총 모은 돈</h2>${goal ? `<span>목표 ${won(goal)}</span>` : ''}</div>
    <div class="goal-top"><span class="big">${won(p.saved)}</span>${goal ? `<span class="goal-pct">${pct(p.saved, goal)}%</span>` : ''}</div>
    ${goal ? `<div class="sub-line">${p.saved >= goal ? '🎉 ' : ''}${paceText(p)}</div>` : ''}
    ${goalBar(dep, gain, spent, p.saved, goal)}
    <ul class="glegend">
      ${row('kept', '모은 돈', won(dep))}
      ${row('inv', '투자 수익', signed(gain), gain > 0 ? 'up' : gain < 0 ? 'down' : '')}
      ${row('leak', '쓴 돈', spent ? `−${won(spent)}` : '0', spent ? 'down' : '')}
      ${goal ? row('left', '남은 금액', won(p.left)) : ''}
    </ul>
    ${fold({ title: '월별 보기', inner: true, sum: '누르면 그 달 돌아보기' }, `<ul class="mtable">
      <li class="mhead"><span>월</span><span>모은 돈</span><span>투자 수익</span><span>쓴 돈</span><span>총 모은 돈</span></li>
      ${months12.join('')}</ul>`)}
  </section>`;
}

// 이동하기: 그 달 상세 · 리포트 (펼치기 아래에 모은다)
function navCard(state, f) {
  const seen = state.reportSeen === String(f.k);
  return `<section class="card list-card nav-list">
    <button class="nav-row" data-action="open-month" data-k="${f.k}"><span class="ic">📅</span>
      <span><b>${f.month}월 돌아보기</b><small>총 모은 돈 ${signed(f.grown)} · 모은 돈 ${won(f.deposit)}${f.spent ? ` · 쓴 돈 ${won(f.spent)}` : ''}</small></span><span class="chev">${ICONS.chev}</span></button>
    ${f.missing.length ? '' : `<button class="nav-row" data-action="open-report" data-k="${f.k}"><span class="ic">🐿️</span>
      <span><b>${f.month}월 리포트${seen ? '' : ' <i class="new-dot"></i>'}</b><small>잘한 점 · 살펴볼 점 · 다음 달 제안</small></span><span class="chev">${ICONS.chev}</span></button>`}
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
  return `${inputCheck(f)}${worthCard(state, f, p)}${yearCard(state, f, p)}${longCard(state, f)}${loanCard(state, f)}${navCard(state, f)}`;
}
