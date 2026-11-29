// 홈: ① 올해 목표를 향해 가고 있나(페이스 그래프) ② 순자산 ③ 이번 달 ④ 펼치기: 장기 목표 · 대출 ⑤ 리포트 도착
import { monthFlow, allMonths, ym, headline } from '../flow.js';
import { yearPace, paceText, longPace, savingsRate } from '../insights.js';
import { won, signed, pct, esc } from '../fmt.js';
import { lineChart } from '../chart.js';
import { ICONS, fold } from '../ui.js';

function inputCheck(f) {
  if (!f.missing.length) return '';
  const total = f.accounts.length + f.side.length + f.missing.length;
  return `<div class="status"><span>✍️ <b>${f.month}월</b> ${total}개 중 ${total - f.missing.length}개 입력됨 · ${f.missing.map((m) => esc(m.sub)).slice(0, 3).join(', ')}${f.missing.length > 3 ? ` 외 ${f.missing.length - 3}개` : ''} 남음</span></div>`;
}

function yearCard(state, f) {
  const { months, settings } = state.model;
  const p = yearPace(months, f.year, settings, f.k);
  if (!p) return '';
  const actual = Array(12).fill(null);
  for (const s of p.series) actual[s.month - 1] = s.cum;
  const series = [{ values: actual, color: 'var(--primary)', area: true, dots: true, width: 2.4 }];
  if (p.goal) {
    series.push({ values: Array.from({ length: 12 }, (_, i) => (p.goal * (i + 1)) / 12), color: 'var(--grey-400)', dashed: true, width: 1.4 });
    if (p.remaining) {
      const proj = Array(12).fill(null);
      proj[p.last - 1] = p.saved;
      let c = p.saved;
      for (let m = p.last + 1; m <= 12; m++) { c += p.avg + (settings.bonusMonth === m ? p.bonus : 0); proj[m - 1] = c; }
      series.push({ values: proj, color: 'var(--primary)', dashed: true, width: 1.6 });
    }
  }
  const ks = Array.from({ length: 12 }, (_, i) => (months.has(ym(f.year, i + 1)) ? ym(f.year, i + 1) : null));
  const chart = lineChart({
    slots: 12, labels: Array.from({ length: 12 }, (_, i) => `${i + 1}`), series, ks, selectedK: null, yMin: 0,
    guides: p.goal ? [{ v: p.goal, label: `목표 ${won(p.goal)}`, color: 'var(--primary)' }] : [],
  });
  const ahead = p.goal ? `<b class="${p.ahead >= 0 ? 'up' : 'down'}">목표선보다 ${won(Math.abs(p.ahead))} ${p.ahead >= 0 ? '앞서요' : '뒤처져요'}</b>` : '';
  return `<section class="card">
    <div class="card-head"><h2>${f.year}년 모은 돈</h2><span>${p.goal ? `목표 ${won(p.goal)}` : ''}</span></div>
    <div class="big">${won(p.saved)}${p.goal ? `<span class="big-pct">${pct(p.saved, p.goal)}%</span>` : ''}</div>
    <div class="sub-line">${p.goal ? `${ahead} · ${paceText(p)}` : '시트 Settings에 yearGoal을 넣으면 목표선이 보여요'}</div>
    <div style="margin-top:12px">${chart}</div>
    <div class="legend"><span><i class="lsq" style="background:var(--primary)"></i>실제 누적</span>${p.goal ? '<span><i class="ldash"></i>목표선</span><span><i class="ldash primary"></i>예상</span>' : ''}${p.bonus ? `<span>🎁 ${settings.bonusMonth}월 성과급 ${won(p.bonus)} 포함 예상</span>` : ''}</div>
  </section>`;
}

function worthCard(state, f) {
  const { months } = state.model;
  const ago = months.has(f.k - 12) ? monthFlow(months, f.k - 12) : null;
  const total = f.netWorth || 1;
  return `<section class="card">
    <div class="card-head"><h2>순자산</h2><span>${f.month}월 기준</span></div>
    <div class="big">${won(f.netWorth)}</div>
    <div class="sub-line">${f.netChange != null ? `지난달보다 <b class="${f.netChange >= 0 ? 'up' : 'down'}">${signed(f.netChange)}</b>` : '기록 첫 달'}${ago ? ` · 작년 이맘때보다 <b class="${f.netWorth - ago.netWorth >= 0 ? 'up' : 'down'}">${signed(f.netWorth - ago.netWorth)}</b>` : ''}</div>
    <div class="stack"><i style="flex:${f.liquid.bal};background:var(--c-save)"></i><i style="flex:${f.locked.bal};background:var(--c-house)"></i></div>
    <div class="legend" style="margin-top:0"><span><i class="lsq" style="background:var(--c-save)"></i>가용자산 ${won(f.liquid.bal)} · ${pct(f.liquid.bal, total)}%</span><span><i class="lsq" style="background:var(--c-house)"></i>장기자산 ${won(f.locked.bal)} · ${pct(f.locked.bal, total)}%</span></div>
    <button class="more" data-action="tab" data-tab="trend">순자산 추이 보기 ${ICONS.chev}</button>
  </section>`;
}

function monthCard(state, f) {
  const { memos, settings } = state.model;
  const goal = settings.monthGoal;
  const met = goal && f.goalDeposit >= goal;
  const rate = savingsRate(f, settings);
  const h = headline(memos, f);
  return `<section class="card">
    <div class="card-head"><h2>${f.month}월에 실제로 모은 돈</h2>${goal ? `<span class="tag ${met ? 'met' : ''}">${met ? '🌰 월 목표 달성' : `월 목표까지 ${won(goal - f.goalDeposit)}`}</span>` : ''}</div>
    <div class="big ${f.saved < 0 ? 'down' : ''}">${won(f.saved)}</div>
    <div class="sub-line">넣은 돈 <b>${won(f.deposit)}</b>${f.spent ? ` − 꺼내 쓴 돈 <b class="down">${won(f.spent)}</b>` : ''}</div>
    <div class="metrics">
      <div><div class="mval">${rate == null ? '—' : `${(rate * 100).toFixed(0)}%`}</div><span class="mlabel">저축률</span></div>
      <div><div class="mval">${won(f.goalDeposit)}</div><span class="mlabel">정기 납입${goal ? ` / ${won(goal)}` : ''}</span></div>
      <div><div class="mval ${f.gain > 0 ? 'up' : f.gain < 0 ? 'down' : ''}">${f.hasPrev ? signed(f.gain) : '—'}</div><span class="mlabel">투자 손익</span></div>
    </div>
    ${h ? `<div class="issue-line"><span>${h.emoji}</span><b>${esc(h.text)}</b>${h.amount ? `<span class="amt down">${signed(-h.amount)}</span>` : ''}</div>` : ''}
    <button class="more" data-action="open-month" data-k="${f.k}">${f.month}월 자세히 ${ICONS.chev}</button>
  </section>`;
}

function longFold(state, f) {
  const lp = longPace(state.model.months, state.model.settings, f.k);
  if (!lp) return '';
  const body = `
    <div class="bar-row" style="margin-top:0"><span>지금 ${won(lp.nw)} / 목표 ${won(lp.goal)}</span><b>${pct(lp.nw, lp.goal)}%</b></div>
    <div class="bar"><i style="width:${Math.min(100, pct(lp.nw, lp.goal))}%"></i></div>
    <ul class="rows" style="margin-top:10px">
      <li><span class="name">지금 페이스<small>최근 1년 순자산 월평균 ${signed(lp.avg)}</small></span><span class="amt">${lp.done ? '달성!' : lp.reachAt ? `${lp.reachAt.year}년 ${lp.reachAt.month}월` : '—'}<small>${lp.done ? '' : `${lp.end.year}년 ${lp.end.month}월 예상 ${won(lp.projected)}`}</small></span></li>
      ${lp.need ? `<li><span class="name">${won(lp.goal)}를 ${lp.end.year}년 ${lp.end.month}월까지<small>남은 ${lp.monthsLeft}개월</small></span><span class="amt">월 ${won(lp.need)}<small>${lp.need > lp.avg ? `지금보다 월 ${won(lp.need - lp.avg)} 더` : '지금 페이스로 충분해요'}</small></span></li>` : ''}
    </ul>
    <p class="grp">이정표</p>
    <ul class="rows">${lp.milestones.map((m) => `<li><span style="font-size:18px">🏁</span><span class="name">${won(m.amount)} 넘음</span><span class="amt">${m.at ? `${m.at.year}년 ${m.at.month}월` : ''}</span></li>`).join('')}
      ${lp.done ? '' : `<li><span style="font-size:18px;filter:grayscale(1);opacity:.5">🏁</span><span class="name">다음 이정표 ${won(lp.next)}</span><span class="amt">${won(lp.next - lp.nw)} 남음</span></li>`}</ul>`;
  return fold({ title: `🏔️ ${lp.end.year}년 ${won(lp.goal)}`, sum: lp.done ? '달성!' : `${won(lp.left)} 남음` }, body);
}

function loanFold(state, f) {
  if (f.loanBal == null) return '';
  const total = state.model.settings.totalLoan;
  const paid = total ? total - f.loanBal : null;
  const body = `${total ? `<div class="bar-row" style="margin-top:0"><span>갚은 원금 ${won(paid)} / ${won(total)}</span><b>${(paid / total * 100).toFixed(1)}%</b></div>
      <div class="bar"><i style="width:${Math.max(0.6, pct(paid, total))}%;background:var(--c-house)"></i></div>` : ''}
    <div class="metrics" style="grid-template-columns:1fr 1fr"><div><div class="mval">${won(f.loanBal)}</div><span class="mlabel">남은 대출</span></div>
      <div><div class="mval">${f.loanRepaid ? won(f.loanRepaid) : '—'}</div><span class="mlabel">이번 달 갚은 원금</span></div></div>
    <p class="muted" style="margin-top:10px">갚은 원금은 주택 지불금으로 순자산에 들어가요</p>`;
  return fold({ title: '🏠 대출 상환', sum: total ? `${(paid / total * 100).toFixed(1)}% 갚음` : won(f.loanBal) }, body);
}

function reportCard(state, f) {
  const seen = state.reportSeen === String(f.k);
  if (f.missing.length) return '';
  return `<button class="home-card${seen ? '' : ' arrived'}" data-action="open-report" data-k="${f.k}"><span class="ic">🐿️</span>
    <span><b>${f.month}월 리포트${seen ? '' : '가 도착했어요'}</b><small>잘한 점 · 살펴볼 점 · 다음 달 제안</small></span><span class="chev">${ICONS.chev}</span></button>`;
}

export function renderHome(state) {
  const latest = allMonths(state.model.months).at(-1);
  const f = monthFlow(state.model.months, latest);
  // 새 리포트는 맨 위 알림으로, 본 뒤에는 맨 아래로
  const fresh = state.reportSeen !== String(f.k);
  const rc = reportCard(state, f);
  return `${inputCheck(f)}${fresh ? rc : ''}${yearCard(state, f)}${worthCard(state, f)}${monthCard(state, f)}${longFold(state, f)}${loanFold(state, f)}${fresh ? '' : rc}`;
}
