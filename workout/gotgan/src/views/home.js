// 곳간 (첫 화면): 체육관 캘린더처럼 "목표 채운 달"이 한눈에. 숫자는 달을 눌러 한 단계 아래에서
import { monthFlow, allMonths, fromYm, ym, headline } from '../flow.js';
import { monthStatus, goalStreak, metCount, yearPace, paceText } from '../insights.js';
import { won, signed, esc } from '../fmt.js';
import { ICONS, acorn } from '../ui.js';

function streakBar(state, latest) {
  const { months, settings } = state.model;
  const goal = settings.monthGoal;
  const lf = monthFlow(months, latest);
  const year = lf.year;
  const count = goal ? metCount(months, goal, year) : allMonths(months).filter((k) => fromYm(k).year === year).length;
  const streak = goalStreak(months, goal, latest);
  const right = lf.missing.length ? `${lf.month}월 입력 중` : streak >= 2 ? `연속 <b>${streak}개월</b>` : count ? '' : '이번 달부터 시작!';
  return `<div class="streak-bar${count ? '' : ' zero'}">
    <span><span class="ic">🌰</span>올해 <b>${count}개월</b> ${goal ? '목표를 채웠어요' : '기록했어요'}</span>
    ${right ? `<span class="sb-right">${right}</span>` : ''}</div>`;
}

function yearGrid(state) {
  const { months, settings } = state.model;
  const goal = settings.monthGoal;
  const ks = allMonths(months);
  const year = state.homeYear;
  const years = [...new Set(ks.map((k) => fromYm(k).year))];
  const now = new Date();
  const nowK = ym(now.getFullYear(), now.getMonth() + 1);
  const cells = [];
  for (let m = 1; m <= 12; m++) {
    const k = ym(year, m);
    const sel = k === state.k ? ' selected' : '';
    if (!months.has(k)) {
      const future = k > Math.max(nowK, ks.at(-1));
      cells.push(`<button class="cell ${future ? 'future' : 'none'}${sel}" disabled><span class="m">${m}월</span>${acorn('none')}<span class="cell-amt"></span></button>`);
      continue;
    }
    const f = monthFlow(months, k);
    const st = monthStatus(f, goal);
    const kind = st.kind === 'partial' ? 'pending' : st.met === false ? 'empty' : 'full';
    cells.push(`<button class="cell${st.kind === 'partial' ? ' partial' : ''}${sel}" data-action="pick" data-k="${k}" aria-label="${m}월 ${st.met ? '목표 달성' : ''}">
      ${st.out ? `<i class="flag${st.out === 'plan' ? ' plan' : ''}"></i>` : ''}
      <span class="m">${m}월</span>${acorn(kind)}<span class="cell-amt ${f.saved < 0 ? 'down' : ''}">${won(f.saved)}</span></button>`);
  }
  return `<section class="card">
    <div class="nav"><button class="icon-btn" data-action="home-year" data-d="-1" ${year <= years[0] ? 'disabled' : ''} aria-label="이전 해">${ICONS.prev}</button>
      <b>${year}년</b>
      <button class="icon-btn" data-action="home-year" data-d="1" ${year >= years.at(-1) ? 'disabled' : ''} aria-label="다음 해">${ICONS.next}</button></div>
    <div class="ygrid">${cells.join('')}</div>
    <div class="legend">
      <span>${acorn('full')}목표 달성</span><span>${acorn('empty')}미달</span>
      <span><i class="ldot" style="background:var(--down)"></i>꺼내 씀</span><span><i class="ldot" style="background:var(--plan)"></i>계획된 지출</span>
      <span style="margin-left:auto">칸 숫자: 실제 모은 돈</span>
    </div></section>`;
}

function selected(state) {
  const { months, memos, settings } = state.model;
  if (!months.has(state.k)) return '';
  const f = monthFlow(months, state.k);
  const st = monthStatus(f, settings.monthGoal);
  const h = headline(memos, f);
  const outs = f.accounts.filter((a) => a.spent > 0).length;
  return `<section class="card">
    <div class="sel-head"><h2>${f.month}월</h2><span>
      ${st.kind === 'partial' ? '<span class="tag">입력 중</span>' : ''}
      ${st.met ? '<span class="tag met">🌰 목표 달성</span>' : st.met === false && st.kind !== 'partial' ? '<span class="tag">목표 미달</span>' : ''}
      ${outs ? `<span class="tag out">꺼내 씀 ${outs}</span>` : ''}</span></div>
    <div class="label">실제로 모은 돈</div>
    <div class="big ${f.saved < 0 ? 'down' : ''}">${won(f.saved)}</div>
    <div class="sub-line">넣은 돈 <b>${won(f.deposit)}</b>${f.spent ? ` − 꺼내 쓴 돈 <b class="down">${won(f.spent)}</b>` : ''}</div>
    ${h ? `<div class="issue-line"><span>${h.emoji}</span><b>${esc(h.text)}</b>${h.amount ? `<span class="amt down">${signed(-h.amount)}</span>` : ''}</div>` : ''}
    <button class="more" data-action="open-month" data-k="${f.k}">자세히 보기 ${ICONS.chev}</button>
  </section>`;
}

function homeCard(state, latest) {
  const { months, settings } = state.model;
  const lf = monthFlow(months, latest);
  if (state.reportSeen !== String(latest) && !lf.missing.length) {
    const goal = settings.monthGoal;
    const met = goal && lf.goalDeposit >= goal;
    return `<button class="home-card arrived" data-action="open-report" data-k="${latest}"><span class="ic">🐿️</span>
      <span><b>${lf.month}월 리포트가 도착했어요</b><small>${met ? '목표 달성 · ' : ''}실제로 ${won(lf.saved)} 모았어요</small></span><span class="chev">${ICONS.chev}</span></button>`;
  }
  const pace = yearPace(months, lf.year, settings.yearGoal, latest);
  if (!pace?.goal) return '';
  const text = [pace.reached ? `올해 목표 ${won(pace.goal)} 달성!` : `올해 목표까지 ${won(pace.left)}`, paceText(pace)];
  return `<button class="home-card" data-action="tab" data-tab="trend"><span class="ic">🗓️</span>
    <span><b>${text[0]}</b><small>${text[1]}</small></span><span class="chev">${ICONS.chev}</span></button>`;
}

export function renderHome(state) {
  const latest = allMonths(state.model.months).at(-1);
  return `${streakBar(state, latest)}${yearGrid(state)}${selected(state)}${homeCard(state, latest)}`;
}
