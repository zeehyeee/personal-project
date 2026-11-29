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

function yearCard(state, f, p) {
  if (!p) return '';
  const { memos, settings } = state.model;
  const goal = p.goal;
  const max = Math.max(goal || 0, ...p.series.map((s) => s.cum), 1);
  const byMonth = new Map(p.series.map((s) => [s.month, s]));
  const rows = [];
  for (let m = 1; m <= 12; m++) {
    const s = byMonth.get(m);
    if (!s) {
      rows.push(`<li class="yrow future"><span class="ym">${m}월</span><span class="ybar"><b>—</b><i></i></span><span class="yv">—</span><span class="badge empty"></span></li>`);
      continue;
    }
    const memo = issueOf(memos, { year: f.year, month: m });
    const badge = s.partial ? '<span class="badge now">입력 중</span>' : s.met == null ? '<span class="badge empty"></span>' : s.met ? '<span class="badge ok">달성</span>' : '<span class="badge no">미달</span>';
    rows.push(`<li class="yrow" data-action="open-month" data-k="${s.k}">
      <span class="ym">${m}월${memo ? `<em title="${esc(memo)}">${emojiFor(memo)}</em>` : ''}</span>
      <span class="ybar"><b>${won(s.cum)}</b><i><u style="width:${Math.max(0, Math.min(100, (s.cum / max) * 100))}%"></u></i></span>
      <span class="yv ${s.grown < 0 ? 'down' : ''}">${signed(s.grown)}</span>${badge}</li>`);
  }
  const bonus = settings.bonusYear && settings.bonusMonth ? `<li class="yrow extra"><span class="ym">${settings.bonusMonth}월</span><span class="ybar"><b>🎁 성과급</b></span><span class="yv">${won(settings.bonusYear)}</span><span class="badge empty">${p.bonus ? '예정' : '내년'}</span></li>` : '';
  return `<section class="card">
    <div class="card-head"><h2>${f.year}년 모은 돈</h2><span>순자산이 늘어난 만큼</span></div>
    <div class="goal-top"><span class="big">${won(p.saved)}</span>${goal ? `<span class="goal-pct">${pct(p.saved, goal)}%</span>` : ''}</div>
    ${goal ? `<div class="bar"><i class="${p.saved >= goal ? 'done' : ''}" style="width:${Math.max(0, Math.min(100, pct(p.saved, goal)))}%"></i></div>
      <div class="tri">
        <div><span>목표</span><b>${won(goal)}</b></div>
        <div><span>남은 금액</span><b>${won(p.left)}</b></div>
        <div><span>월 목표</span><b>${settings.monthGoal ? won(settings.monthGoal) : '—'}</b></div>
      </div>
      <p class="say">${p.saved >= goal ? '🎉' : '🗓️'} ${paceText(p)}</p>` : '<p class="say">시트 Settings에 yearGoal을 넣으면 목표 진행이 보여요</p>'}
    <ul class="ytable">
      <li class="yhead"><span>월</span><span>누적</span><span>늘어난 돈</span><span>${settings.monthGoal ? '월 목표' : ''}</span></li>
      ${rows.join('')}${bonus}
    </ul>
    <p class="muted" style="margin-top:10px">월 목표 달성은 정기 납입 기준 · 줄을 누르면 그 달 상세</p>
  </section>`;
}

function monthLine(state, f) {
  const goal = state.model.settings.monthGoal;
  const met = goal && f.goalDeposit >= goal;
  return `<button class="home-card" data-action="open-month" data-k="${f.k}"><span class="ic">📅</span>
    <span><b>${f.month}월 순자산 ${f.netChange != null ? signed(f.netChange) : won(f.grown)}</b>
    <small>정기 납입 ${won(f.goalDeposit)}${goal ? (met ? ' · 월 목표 달성' : ` · 월 목표까지 ${won(goal - f.goalDeposit)}`) : ''}</small></span><span class="chev">${ICONS.chev}</span></button>`;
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
  const total = state.model.settings.totalLoan;
  const paid = total ? total - f.loanBal : null;
  const body = `${total ? `<div class="bar"><i style="width:${Math.max(0.6, pct(paid, total))}%;background:var(--c-house)"></i></div>` : ''}
    <ul class="rows" style="margin-top:10px">
      <li><span class="name">남은 대출</span><span class="amt">${won(f.loanBal)}</span></li>
      ${total ? `<li><span class="name">갚은 원금</span><span class="amt">${won(paid)}</span></li>` : ''}
      <li><span class="name">이번 달 갚은 원금</span><span class="amt">${f.loanRepaid ? won(f.loanRepaid) : '—'}</span></li>
    </ul>`;
  return fold({ title: '🏠 대출', sum: total ? `${(paid / total * 100).toFixed(1)}% 갚음` : won(f.loanBal) }, body);
}

function reportCard(state, f) {
  if (f.missing.length) return '';
  const seen = state.reportSeen === String(f.k);
  return `<button class="home-card${seen ? '' : ' arrived'}" data-action="open-report" data-k="${f.k}"><span class="ic">🐿️</span>
    <span><b>${f.month}월 리포트${seen ? '' : '가 도착했어요'}</b><small>잘한 점 · 살펴볼 점 · 다음 달 제안</small></span><span class="chev">${ICONS.chev}</span></button>`;
}

export function renderHome(state) {
  const latest = allMonths(state.model.months).at(-1);
  const f = monthFlow(state.model.months, latest);
  const p = yearPace(state.model.months, f.year, state.model.settings, latest);
  return `${inputCheck(f)}${worthCard(state, f, p)}${yearCard(state, f, p)}${monthLine(state, f)}${longCard(state, f)}${loanCard(state, f)}${reportCard(state, f)}`;
}
