// 홈: 이번 달 리포트. 넣은 돈 − 꺼내 쓴 돈 = 실제 모은 돈, 어디로 모았고 어디서 꺼냈는지
import { monthFlow, allMonths, fromYm, reasonOf, reasonKey, issueOf, ISSUE_KEY, emojiFor, CAT_COLOR } from '../flow.js';
import { won, signed, pct, esc } from '../fmt.js';

export const REASON_CHIPS = ['🏥 병원비', '✈️ 여행', '💐 경조사', '🏠 집', '🚗 차', '🎁 선물', '🧾 세금'];

export function monthNav(state) {
  const ks = allMonths(state.model.months);
  const { year, month } = fromYm(state.k);
  return `<div class="nav">
    <button data-action="month" data-d="-1" aria-label="이전 달" ${state.k <= ks[0] ? 'disabled' : ''}>‹</button>
    <b>${year}년 ${month}월</b>
    <button data-action="month" data-d="1" aria-label="다음 달" ${state.k >= ks.at(-1) ? 'disabled' : ''}>›</button>
  </div>`;
}

function bubble(f, prev, goal) {
  if (!f.hasPrev) return '곳간 기록을<br>시작했어요!';
  const unplanned = f.spent - f.spentPlanned;
  const met = goal ? f.goalDeposit >= goal : false;
  if (unplanned > 0 && met) return '목표는 채웠어요!<br>급한 일엔 꺼내 써도 괜찮아요';
  if (unplanned > 0) return '꺼내 쓴 달도 있죠<br>다음 달에 다시 채워요';
  if (met) return '도토리 가득 🌰<br>이번 달 완벽해요';
  if (prev?.hasPrev && f.saved > prev.saved) return '지난달보다<br>더 모았어요!';
  return '차곡차곡<br>모으는 중이에요';
}

// 폭포 막대: 넣은 돈 → 꺼내 쓴 돈 → 실제 모은 돈 → 투자 손익 → 순자산 변화
function waterfall(f) {
  const net = f.saved + f.gain;
  const lo = Math.min(0, f.saved, net, f.saved + Math.min(0, f.gain));
  const hi = Math.max(f.deposit, f.saved, net, f.saved + Math.max(0, f.gain), 1);
  const span = hi - lo;
  const seg = (a, b, color) => {
    if (a === b) return '<span class="track"></span>';
    const l = ((Math.min(a, b) - lo) / span) * 100;
    const w = (Math.abs(b - a) / span) * 100;
    return `<span class="track"><i style="left:${l}%;width:${Math.max(w, 1.2)}%;background:${color}"></i></span>`;
  };
  const unplanned = f.spent - f.spentPlanned;
  const rows = [
    `<li><span class="lbl">넣은 돈</span>${seg(0, f.deposit, 'var(--green)')}<span class="val num up">${signed(f.deposit)}</span></li>`,
    `<li><span class="lbl">꺼내 쓴 돈</span>${seg(f.deposit, f.deposit - f.spent, 'var(--red)')}<span class="val num ${f.spent ? 'down' : ''}">${f.spent ? signed(-f.spent) : '0'}</span></li>`,
  ];
  if (unplanned && f.spentPlanned) {
    rows.push(`<li class="sub"><span class="lbl">예상 밖</span><span></span><span class="val num">${won(unplanned)}</span></li>`);
    rows.push(`<li class="sub"><span class="lbl">계획된 지출</span><span></span><span class="val num">${won(f.spentPlanned)}</span></li>`);
  }
  rows.push(`<li class="total"><span class="lbl">실제 모은 돈</span>${seg(0, f.saved, 'var(--t1)')}<span class="val num">${signed(f.saved)}</span></li>`);
  if (f.gain) rows.push(`<li><span class="lbl">투자 손익</span>${seg(f.saved, net, f.gain > 0 ? 'var(--c-stock)' : 'var(--red)')}<span class="val num ${f.gain > 0 ? 'up' : 'down'}">${signed(f.gain)}</span></li>`);
  rows.push(`<li><span class="lbl">순자산 변화</span>${seg(0, net, 'var(--c-house)')}<span class="val num">${signed(net)}</span></li>`);
  return `<ul class="flow">${rows.join('')}</ul>`;
}

function saveState(state, f, key) {
  const s = state.saving[`${f.year}-${f.month}|${key}`];
  if (!s) return '';
  if (s.status === 'saving') return '<p class="save-state">시트에 저장하는 중…</p>';
  if (s.status === 'ok') return '<p class="save-state ok">시트에 저장했어요 ✓</p>';
  return `<p class="save-state err">시트 저장을 확인하지 못했어요 · <button data-action="retry-memo" data-key="${esc(`${f.year}-${f.month}|${key}`)}">다시</button></p>`;
}

function editor(state, key, value, placeholder, chips = true) {
  return `<form class="editor" data-memo="${esc(key)}">
    ${chips ? `<div class="chips">${REASON_CHIPS.map((c) => `<button type="button" class="chip" data-action="chip" data-text="${esc(c.split(' ')[1])}">${c}</button>`).join('')}</div>` : ''}
    <div class="input-row"><input name="memo" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="40" enterkeyhint="done">
    <button class="btn">저장</button><button type="button" class="btn ghost" data-action="cancel-edit">취소</button></div>
  </form>`;
}

function outsCard(state, f) {
  const outs = f.accounts.filter((a) => a.spent > 0).sort((a, b) => b.spent - a.spent);
  if (!f.hasPrev) return '';
  if (!outs.length) return `<section class="card"><h2>어디서 꺼냈나</h2><p class="empty-note">이번 달은 꺼내 쓴 돈이 없어요 🌰 <b>넣은 만큼 그대로</b> 모았어요</p></section>`;
  const items = outs.map((a) => {
    const key = reasonKey(a.sub);
    const reason = reasonOf(state.model.memos, f, a);
    const editing = state.editing === key;
    const emoji = reason ? emojiFor(reason) : a.planned ? '✈️' : '💸';
    return `<li class="out${a.planned ? ' planned' : ''}">
      <div class="out-head"><span class="out-emoji">${emoji}</span>
        <span class="out-main"><b>${esc(a.sub)}</b><small>${a.planned ? '계획된 지출 · ' : ''}넣은 돈 ${won(a.dep)} · 잔액 ${signed(a.delta)}</small></span>
        <span class="out-amt num">${signed(-a.spent)}</span></div>
      ${editing ? editor(state, key, reason, '무슨 일이었나요?')
        : reason ? `<p class="reason-text">${esc(reason)} <button data-action="edit" data-key="${esc(key)}">고치기</button></p>`
          : `<button class="reason-btn" data-action="edit" data-key="${esc(key)}">무슨 일이었나요? 사유 남기기</button>`}
      ${saveState(state, f, key)}
    </li>`;
  }).join('');
  return `<section class="card"><div class="sec-title"><h2>어디서 꺼냈나</h2><span>넣은 돈 − 잔액 변화로 계산</span></div><ul class="outs">${items}</ul></section>`;
}

function intoCard(f) {
  const deps = f.accounts.filter((a) => a.cat !== 'loan' && a.dep > 0);
  if (!deps.length) return '';
  const max = Math.max(...deps.map((a) => a.dep));
  const group = (g, title) => {
    const list = deps.filter((a) => a.group === g).sort((a, b) => b.dep - a.dep);
    if (!list.length) return '';
    const total = list.reduce((s, a) => s + a.dep, 0);
    return `<p class="grp-title">${title} · ${won(total)}</p><ul class="rows">${list.map((a) => `<li>
      <span class="dot" style="background:${CAT_COLOR[a.cat]}"></span>
      <span class="name">${esc(a.sub)}${a.who !== 'with' ? `<span class="who">${esc(a.who)}</span>` : ''}
        <span class="minibar"><i style="width:${pct(a.dep, max)}%;background:${CAT_COLOR[a.cat]}"></i></span></span>
      <span class="amt num">${won(a.dep)}</span></li>`).join('')}</ul>`;
  };
  return `<section class="card"><h2>어디로 모았나</h2><p class="lead">이번 달 넣은 돈 ${won(f.deposit)}</p>
    ${group('liquid', '쓸 수 있는 돈 (현금·주식)')}${group('locked', '묶인 돈 (연금·주택)')}</section>`;
}

function splitCard(f) {
  if (!f.hasPrev) return '';
  const cell = (cls, title, sub, g) => `<div class="${cls}"><div class="k">${title} <em>${sub}</em></div>
    <div class="v num ${g.saved < 0 ? 'down' : ''}">${signed(g.saved)}</div><div class="s">지금 ${won(g.bal)}</div></div>`;
  return `<section class="card"><h2>모은 돈은 어디에 쌓였나</h2><p class="lead">투자 손익은 빼고, 실제 모은 돈만 둘로 나눠 봐요</p>
    <div class="split">${cell('liquid', '쓸 수 있는 돈', '현금·주식', f.liquid)}${cell('locked', '묶인 돈', '연금·주택', f.locked)}</div></section>`;
}

function issueCard(state, f) {
  const issue = issueOf(state.model.memos, f);
  const editing = state.editing === ISSUE_KEY;
  return `<section class="card"><h2>이번 달 한 줄</h2><p class="lead">흐름 탭 그래프 위에 바로 보여요</p>
    ${editing ? editor(state, ISSUE_KEY, issue, '예: 보너스 받음, 이사 준비', false).replace('class="editor"', 'class="editor" style="margin-left:0"')
      : `<div class="issue"><span class="out-emoji">${issue ? emojiFor(issue) : '✏️'}</span><p class="${issue ? '' : 'ph'}">${issue ? esc(issue) : '이번 달 무슨 일이 있었는지 남겨 두세요'}</p>
        <button class="chip" data-action="edit" data-key="${ISSUE_KEY}">${issue ? '고치기' : '쓰기'}</button></div>`}
    ${saveState(state, f, ISSUE_KEY)}</section>`;
}

function compareCard(state, f) {
  const ks = allMonths(state.model.months).filter((k) => k < f.k);
  const prevs = ks.slice(-3).map((k) => monthFlow(state.model.months, k)).filter((x) => x.hasPrev);
  if (!prevs.length || !f.hasPrev) return '';
  const last = prevs.at(-1);
  const avg = prevs.reduce((s, x) => s + x.saved, 0) / prevs.length;
  const diff = (v) => `<small class="${f.saved - v >= 0 ? 'up' : 'down'}" style="font-size:12px">${f.saved - v >= 0 ? '▲' : '▼'} ${won(Math.abs(f.saved - v))}</small>`;
  return `<section class="card"><h2>비교</h2><p class="lead">실제 모은 돈 기준</p><div class="compare">
    <div><span>지난달</span><b class="num">${signed(last.saved)}</b>${diff(last.saved)}</div>
    <div><span>최근 ${prevs.length}개월 평균</span><b class="num">${signed(avg)}</b>${diff(avg)}</div></div></section>`;
}

export function renderHome(state) {
  const { months, settings } = state.model;
  const f = monthFlow(months, state.k);
  const prevK = allMonths(months).filter((k) => k < state.k).at(-1);
  const prev = prevK != null ? monthFlow(months, prevK) : null;
  const goal = settings.monthGoal;
  const met = goal && f.goalDeposit >= goal;
  const missing = f.missing.length ? `<div class="notice">✍️ <span>${f.month}월은 ${f.missing.map((m) => esc(m.sub)).slice(0, 3).join(', ')}${f.missing.length > 3 ? ` 외 ${f.missing.length - 3}개` : ''}가 아직 입력 전이에요. 입력하면 꺼내 쓴 돈까지 정확해져요</span></div>` : '';
  return `${monthNav(state)}${missing}
    <section class="hero">
      <div class="mascot"><span class="bubble">${bubble(f, prev, goal)}</span><span class="pet">🐿️</span></div>
      <div class="hero-label">${f.month}월에 실제로 모은 돈</div>
      <div class="hero-amt num ${f.saved < 0 ? 'down' : ''}">${won(f.saved)}</div>
      <div class="hero-sub">넣은 돈 <b class="num">${won(f.deposit)}</b>${f.spent ? ` − 꺼내 쓴 돈 <b class="num down">${won(f.spent)}</b>` : ''}</div>
      ${goal ? `<div class="goal"><div class="goal-row"><span>월 목표 ${won(goal)} · 넣은 돈 기준</span><b class="${met ? 'done' : ''}">${met ? '달성 ✓' : `${won(goal - f.goalDeposit)} 남음`}</b></div>
        <div class="bar"><i class="${met ? 'done' : ''}" style="width:${Math.min(100, pct(f.goalDeposit, goal))}%"></i></div></div>` : ''}
      <div class="hero-stats">
        <div><span>투자 손익</span><b class="num ${f.gain > 0 ? 'up' : f.gain < 0 ? 'down' : ''}">${f.hasPrev ? signed(f.gain) : '—'}</b></div>
        <div><span>순자산 변화</span><b class="num">${f.netChange == null ? '—' : signed(f.netChange)}</b></div>
        <div><span>대출 상환</span><b class="num">${f.loanRepaid ? won(f.loanRepaid) : '—'}</b></div>
      </div>
    </section>
    ${f.hasPrev ? `<section class="card"><h2>이번 달 돈 흐름</h2><p class="lead">통장 잔액이 넣은 만큼 늘지 않았으면 꺼내 쓴 돈으로 봐요</p>${waterfall(f)}</section>`
      : '<div class="notice">🌱 <span>기록 첫 달이라 지난달과 비교할 수 없어요. 꺼내 쓴 돈은 다음 달부터 계산돼요</span></div>'}
    ${outsCard(state, f)}
    ${splitCard(f)}
    ${intoCard(f)}
    ${issueCard(state, f)}
    ${compareCard(state, f)}`;
}

