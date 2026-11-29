// 그 달 조각들 (상세 탭에서 쓴다): 계산식(모은 돈 + 투자 수익 − 쓴 돈 = 총 모은 돈), 한 문장, 쓴 돈과 사유, 한 줄 메모
import { monthFlow, reasonOf, reasonKey, issueOf, ISSUE_KEY, emojiFor, CAT_COLOR } from '../flow.js';
import { won, signed, pct, esc } from '../fmt.js';
import { ICONS, fold } from '../ui.js';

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

// 그달 계산식: 모은 돈 + 투자 수익 − 쓴 돈 = 총 모은 돈. 줄마다 숫자 하나와 막대 하나 (단색, 같은 기준)
export function equation(f) {
  const max = Math.max(1, f.deposit, Math.abs(f.profit), f.spent, Math.abs(f.grown));
  const w = (v) => `${Math.max(Math.abs(v) ? 1.5 : 0, (Math.abs(v) / max) * 100)}%`;
  const row = (name, v, text, color, cls = '') => `<li class="eq${cls}"><span class="eq-n">${name}</span>
    <span class="eq-bar"><i style="width:${w(v)};background:${color}"></i></span><b class="eq-v ${v < 0 ? 'down' : ''}">${text}</b></li>`;
  return `<ul class="eqs">
    ${row('모은 돈', f.deposit, won(f.deposit), 'var(--c-save)')}
    ${row('투자 수익', f.profit, f.profit ? signed(f.profit) : '0', 'var(--c-stock)')}
    ${row('쓴 돈', -f.spent, f.spent ? `−${won(f.spent)}` : '0', 'var(--down)')}
    ${row('총 모은 돈', f.grown, signed(f.grown), 'var(--grey-800)', ' total')}
  </ul>`;
}

// 필요한 달에만 한 문장: 쓴 돈이 있거나 투자 수익이 모은 돈의 10%를 넘을 때
export function bridgeSay(state, f) {
  if (!f.spent && Math.abs(f.profit) < f.deposit * 0.1) return '';
  const out = f.accounts.filter((a) => a.spent > 0).sort((a, b) => b.spent - a.spent)[0];
  const reason = out ? reasonOf(state.model.memos, f, out) : '';
  const parts = [`${won(f.deposit)} 모으고`];
  if (f.spent) parts.push(`${reason ? `${reason}로 ` : ''}${won(f.spent)} 썼${f.profit > 0 ? '지만' : '고'}`);
  if (f.profit) parts.push(`투자 수익 ${signed(f.profit)}${f.profit > 0 ? '으로' : '까지 더해'}`);
  return `<p class="say-box">${parts.join(', ')} 총 ${won(f.grown)} 모았어요</p>`;
}

export function outsCard(state, f) {
  const outs = f.accounts.filter((a) => a.spent > 0).sort((a, b) => b.spent - a.spent);
  if (!outs.length) return `<section class="card"><h2>쓴 돈</h2><p class="empty-note" style="margin-top:8px">쓴 돈이 없어요</p></section>`;
  const items = outs.map((a) => {
    const key = reasonKey(a.sub);
    const reason = reasonOf(state.model.memos, f, a);
    const emoji = reason ? emojiFor(reason) : '💸';
    return `<li class="out">
      <div class="out-head"><span class="ico">${emoji}</span>
        <span class="out-main"><b>${esc(a.sub)}</b><small>모은 돈 ${won(a.dep)} · 잔액 ${signed(a.delta)}${a.out ? ' · 시트에 적은 출금' : ''}</small></span>
        <span class="out-amt">${signed(-a.spent)}</span></div>
      ${state.editing === key ? editor(key, reason, '무슨 일이었나요?')
        : reason ? `<p class="reason">${esc(reason)} <button data-action="edit" data-key="${esc(key)}">고치기</button></p>`
          : `<button class="reason-btn" data-action="edit" data-key="${esc(key)}">무슨 일이었나요? 사유 남기기</button>`}
      ${saveState(state, f, key)}
    </li>`;
  }).join('');
  return `<section class="card"><div class="card-head"><h2>쓴 돈</h2><span>${won(f.spent)}</span></div><ul class="outs">${items}</ul></section>`;
}

export function issueCard(state, f) {
  const issue = issueOf(state.model.memos, f);
  return `<section class="card"><div class="card-head"><h2>이번 달 한 줄</h2></div>
    ${state.editing === ISSUE_KEY ? editor(ISSUE_KEY, issue, '예: 보너스, 이사 준비', { chips: false, full: true })
      : `<div class="out-head"><span class="ico" style="background:var(--primary-50)">${issue ? emojiFor(issue) : '✏️'}</span>
        <span class="out-main"><b style="font-weight:${issue ? 600 : 400};color:${issue ? 'inherit' : 'var(--muted)'}">${issue ? esc(issue) : '무슨 일이 있었는지 남겨 두세요'}</b></span>
        <button class="chip" data-action="edit" data-key="${ISSUE_KEY}">${issue ? '고치기' : '쓰기'}</button></div>`}
    ${saveState(state, f, ISSUE_KEY, true)}</section>`;
}

export function monthTitle(f) {
  return `${f.year}년 ${f.month}월`;
}

