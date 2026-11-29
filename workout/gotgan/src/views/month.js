// 그 달 상세 (한 단계 아래 화면): 실제 모은 돈 → 꺼내 쓴 돈과 사유 → 펼치기(돈 흐름, 어디로 모았나) → 한 줄
import { monthFlow, reasonOf, reasonKey, issueOf, ISSUE_KEY, emojiFor, CAT_COLOR } from '../flow.js';
import { won, signed, pct, esc } from '../fmt.js';
import { ICONS, fold } from '../ui.js';
import { savingsRate } from '../insights.js';

export const REASON_CHIPS = ['🏥 병원비', '✈️ 여행', '💐 경조사', '🏠 집', '🚗 차', '🎁 선물', '🧾 세금'];

export function saveState(state, f, key, full = false) {
  const s = state.saving[`${f.year}-${f.month}|${key}`];
  if (!s) return '';
  const cls = `save-state${full ? ' full' : ''}`;
  if (s.status === 'saving') return `<p class="${cls}">시트에 저장하는 중…</p>`;
  if (s.status === 'ok') return `<p class="${cls} ok">시트에 저장했어요 ✓</p>`;
  return `<p class="${cls} err">시트 저장을 확인하지 못했어요 · <button data-action="retry-memo" data-key="${esc(`${f.year}-${f.month}|${key}`)}">다시</button></p>`;
}

function editor(key, value, placeholder, { chips = true, full = false } = {}) {
  return `<form class="editor${full ? ' full' : ''}" data-memo="${esc(key)}">
    ${chips ? `<div class="chips">${REASON_CHIPS.map((c) => `<button type="button" class="chip" data-action="chip" data-text="${esc(c.split(' ')[1])}">${c}</button>`).join('')}</div>` : ''}
    <div class="input-row"><input name="memo" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="40" enterkeyhint="done">
    <button class="btn">저장</button><button type="button" class="btn ghost" data-action="cancel-edit">취소</button></div>
  </form>`;
}

function waterfall(f) {
  const net = f.saved + f.gain;
  const lo = Math.min(0, f.saved, net);
  const hi = Math.max(f.deposit, f.saved, net, 1);
  const span = hi - lo;
  const seg = (a, b, color) => {
    if (a === b) return '<span class="track"></span>';
    const l = ((Math.min(a, b) - lo) / span) * 100;
    return `<span class="track"><i style="left:${l}%;width:${Math.max((Math.abs(b - a) / span) * 100, 1.2)}%;background:${color}"></i></span>`;
  };
  return `<ul class="flow">
    <li><span class="lbl">넣은 돈</span>${seg(0, f.deposit, 'var(--c-save)')}<span class="val up">${signed(f.deposit)}</span></li>
    <li><span class="lbl">꺼내 쓴 돈</span>${seg(f.deposit, f.deposit - f.spent, 'var(--down)')}<span class="val ${f.spent ? 'down' : ''}">${f.spent ? signed(-f.spent) : '0'}</span></li>
    <li class="total"><span class="lbl">실제 모은 돈</span>${seg(0, f.saved, 'var(--grey-900)')}<span class="val">${signed(f.saved)}</span></li>
    <li><span class="lbl">투자 손익</span>${seg(f.saved, net, f.gain >= 0 ? 'var(--c-stock)' : 'var(--down)')}<span class="val ${f.gain > 0 ? 'up' : f.gain < 0 ? 'down' : ''}">${signed(f.gain)}</span></li>
    <li><span class="lbl">순자산 변화</span>${seg(0, net, 'var(--c-house)')}<span class="val">${signed(net)}</span></li>
  </ul><p class="muted" style="margin-top:10px">저축 통장 잔액이 넣은 만큼 늘지 않았으면 그 차이를 꺼내 쓴 돈으로 봐요</p>`;
}

function outsCard(state, f) {
  const outs = f.accounts.filter((a) => a.spent > 0).sort((a, b) => b.spent - a.spent);
  if (!outs.length) return `<section class="card"><h2>꺼내 쓴 돈</h2><p class="empty-note" style="margin-top:8px">이번 달은 꺼내 쓴 돈 없이 넣은 만큼 다 모았어요 🌰</p></section>`;
  const items = outs.map((a) => {
    const key = reasonKey(a.sub);
    const reason = reasonOf(state.model.memos, f, a);
    const emoji = reason ? emojiFor(reason) : '💸';
    return `<li class="out">
      <div class="out-head"><span class="ico">${emoji}</span>
        <span class="out-main"><b>${esc(a.sub)}</b><small>넣은 돈 ${won(a.dep)} · 잔액 ${signed(a.delta)}${a.out ? ' · 시트에 적은 출금' : ''}</small></span>
        <span class="out-amt">${signed(-a.spent)}</span></div>
      ${state.editing === key ? editor(key, reason, '무슨 일이었나요?')
        : reason ? `<p class="reason">${esc(reason)} <button data-action="edit" data-key="${esc(key)}">고치기</button></p>`
          : `<button class="reason-btn" data-action="edit" data-key="${esc(key)}">무슨 일이었나요? 사유 남기기</button>`}
      ${saveState(state, f, key)}
    </li>`;
  }).join('');
  return `<section class="card"><div class="card-head"><h2>꺼내 쓴 돈</h2><span>${won(f.spent)}</span></div><ul class="outs">${items}</ul></section>`;
}

function intoFold(f) {
  const deps = f.accounts.filter((a) => a.cat !== 'loan' && a.dep > 0);
  if (!deps.length) return '';
  const max = Math.max(...deps.map((a) => a.dep));
  const sumOf = (g) => deps.filter((a) => a.group === g).reduce((s, a) => s + a.dep, 0);
  const rows = (g, title) => {
    const list = deps.filter((a) => a.group === g).sort((a, b) => b.dep - a.dep);
    if (!list.length) return '';
    return `<p class="grp">${title} · ${won(sumOf(g))}</p><ul class="rows">${list.map((a) => `<li><span class="dot" style="background:${CAT_COLOR[a.cat]}"></span>
      <span class="name">${esc(a.sub)}${a.who !== 'with' ? `<span class="who">${esc(a.who)}</span>` : ''}<span class="minibar"><i style="width:${pct(a.dep, max)}%;background:${CAT_COLOR[a.cat]}"></i></span></span>
      <span class="amt">${won(a.dep)}</span></li>`).join('')}</ul>`;
  };
  const split = f.hasPrev ? `<div class="split" style="margin-bottom:16px">
      <div><div class="k">가용자산</div><div class="v ${f.liquid.saved < 0 ? 'down' : ''}">${signed(f.liquid.saved)}</div><div class="s">실제로 늘어난 돈</div></div>
      <div><div class="k">장기자산</div><div class="v">${signed(f.locked.saved)}</div><div class="s">실제로 늘어난 돈</div></div></div>` : '';
  return fold({ title: '어디로 모았나', sum: `가용 ${won(sumOf('liquid'))} · 장기 ${won(sumOf('locked'))}` },
    `${split}${rows('liquid', '가용자산')}${rows('locked', '장기자산')}`);
}

function issueCard(state, f) {
  const issue = issueOf(state.model.memos, f);
  return `<section class="card"><div class="card-head"><h2>이번 달 한 줄</h2><span>추이 그래프에 이모지로 보여요</span></div>
    ${state.editing === ISSUE_KEY ? editor(ISSUE_KEY, issue, '예: 보너스, 이사 준비', { chips: false, full: true })
      : `<div class="out-head"><span class="ico" style="background:var(--primary-50)">${issue ? emojiFor(issue) : '✏️'}</span>
        <span class="out-main"><b style="font-weight:${issue ? 600 : 400};color:${issue ? 'inherit' : 'var(--muted)'}">${issue ? esc(issue) : '무슨 일이 있었는지 남겨 두세요'}</b></span>
        <button class="chip" data-action="edit" data-key="${ISSUE_KEY}">${issue ? '고치기' : '쓰기'}</button></div>`}
    ${saveState(state, f, ISSUE_KEY, true)}</section>`;
}

export function monthTitle(f) {
  return `${f.year}년 ${f.month}월`;
}

export function renderMonth(state) {
  const { months, settings } = state.model;
  const f = monthFlow(months, state.k);
  const goal = settings.monthGoal;
  const met = goal && f.goalDeposit >= goal;
  const rate = savingsRate(f, settings);
  const side = f.side.length ? `<p class="muted" style="margin-top:12px">✈️ 따로 보는 통장: ${f.side.map((a) => `${esc(a.sub)} +${won(a.dep)}${a.spent ? ` · 쓴 돈 ${won(a.spent)}` : ''}`).join(' / ')}</p>` : '';
  return `
    ${f.missing.length ? `<div class="status"><span>✍️ ${f.missing.map((m) => esc(m.sub)).slice(0, 3).join(', ')}${f.missing.length > 3 ? ` 외 ${f.missing.length - 3}개` : ''}는 아직 입력 전이에요</span></div>` : ''}
    ${!f.hasPrev ? '<div class="status"><span>🌱 기록 첫 달이라 꺼내 쓴 돈은 다음 달부터 계산돼요</span></div>' : ''}
    <section class="card">
      <div class="label">실제로 모은 돈</div>
      <div class="big ${f.saved < 0 ? 'down' : ''}">${won(f.saved)}</div>
      ${rate != null ? `<div class="sub-line">저축률 <b>${(rate * 100).toFixed(0)}%</b> · 수입 ${won(settings.monthlyIncome)} 중</div>` : ''}
      ${goal ? `<div class="bar-row"><span>월 목표 ${won(goal)} · 정기 납입 ${won(f.goalDeposit)}</span><b class="${met ? 'done' : ''}">${met ? '달성 🌰' : `${won(goal - f.goalDeposit)} 남음`}</b></div>
        <div class="bar"><i class="${met ? 'done' : ''}" style="width:${Math.min(100, pct(f.goalDeposit, goal))}%"></i></div>` : ''}
      <div class="metrics">
        <div><div class="mval up">${won(f.deposit)}</div><span class="mlabel">넣은 돈</span></div>
        <div><div class="mval ${f.spent ? 'down' : ''}">${f.spent ? won(f.spent) : '0'}</div><span class="mlabel">꺼내 쓴 돈</span></div>
        <div><div class="mval ${f.gain > 0 ? 'up' : f.gain < 0 ? 'down' : ''}">${f.hasPrev ? signed(f.gain) : '—'}</div><span class="mlabel">투자 손익</span></div>
      </div>
      ${side}
    </section>
    ${f.hasPrev ? outsCard(state, f) : ''}
    ${f.hasPrev ? fold({ title: '돈 흐름', sum: `순자산 ${signed(f.saved + f.gain)}` }, waterfall(f)) : ''}
    ${intoFold(f)}
    ${issueCard(state, f)}
    <button class="more" style="background:var(--surface)" data-action="open-report" data-k="${f.k}">${f.month}월 리포트 보기 ${ICONS.chev}</button>`;
}
