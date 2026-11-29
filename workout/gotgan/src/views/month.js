// 그 달 조각들 (상세 탭에서 쓴다): 숫자 세 줄, 이번 달 메모, 쓴 돈과 사유
import { reasonOf, reasonKey, issueOf, ISSUE_KEY } from '../flow.js';
import { won, signed, esc } from '../fmt.js';
import { ICONS, accName, whoTag } from '../ui.js';

export const REASON_CHIPS = ['병원비', '여행', '경조사', '집', '차', '선물', '세금'];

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
    ${chips ? `<div class="chips">${REASON_CHIPS.map((c) => `<button type="button" class="chip" data-action="chip" data-text="${esc(c)}">${c}</button>`).join('')}</div>` : ''}
    <div class="input-row"><input name="memo" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="40" enterkeyhint="done">
    <button class="btn">저장</button><button type="button" class="btn ghost" data-action="cancel-edit">취소</button></div>
  </form>`;
}

// 그 달 계산 줄 (홈 올해 카드와 같은 순서): 모은 돈 − 쓴 돈 = 저축 ± 투자 수익 = 총 모은 돈
export function numbers(f) {
  const row = (cls, name, text) => `<li class="${cls}"><span class="n">${name}</span><b>${text}</b></li>`;
  return `<ul class="nums ladder-m">
    ${row('', '쓴 돈', f.spent ? `−${won(f.spent)}` : '0')}
    ${row('strong', '저축', won(f.deposit - f.spent))}
    ${row('', '투자 수익', f.profit ? signed(f.profit) : '0')}
    ${row('strong', '총 모은 돈', signed(f.grown))}
  </ul>`;
}

// 이번 달 메모: 요약 카드 안에서 바로 (연필 하나)
export function monthMemo(state, f) {
  const memo = issueOf(state.model.memos, f);
  if (state.editing === ISSUE_KEY) return `<div class="memo-box">${editor(ISSUE_KEY, memo, '이번 달 메모', { chips: false, full: true })}${saveState(state, f, ISSUE_KEY, true)}</div>`;
  return `<button class="memo-box" data-action="edit" data-key="${ISSUE_KEY}"><span class="${memo ? '' : 'ph'}">${memo ? esc(memo) : '이번 달 메모'}</span><span class="pen">${ICONS.pencil}</span></button>${saveState(state, f, ISSUE_KEY, true)}`;
}

// 쓴 돈: 통장 · 금액 · 사유(연필로 고치기)
export function outsCard(state, f) {
  const outs = f.accounts.filter((a) => a.spent > 0).sort((a, b) => b.spent - a.spent);
  if (!outs.length) return '';
  const items = outs.map((a) => {
    const key = reasonKey(a.sub);
    const reason = reasonOf(state.model.memos, f, a);
    return `<li class="out2">
      <div class="out2-head"><b>${esc(accName(a))}</b>${whoTag(a.who)}<span class="out2-amt">−${won(a.spent)}</span></div>
      ${state.editing === key ? editor(key, reason, '무슨 일이었나요?', { full: true })
        : `<button class="out2-why" data-action="edit" data-key="${esc(key)}"><span class="${reason ? '' : 'ph'}">${reason ? esc(reason) : '사유'}</span><span class="pen">${ICONS.pencil}</span></button>`}
      ${saveState(state, f, key, true)}
    </li>`;
  }).join('');
  return `<div class="grp-head"><b>쓴 돈</b></div>
    <section class="card list-card">${outs.length > 1 ? `<div class="blk-head"><b>−${won(f.spent)}</b><span>이번 달 꺼낸 돈 ${outs.length}건</span></div>` : ''}<ul class="outs2">${items}</ul>${outs.some((a) => a.sub.includes('비상금')) ? '<p class="blk-note role-note">비상금은 이런 때 쓰려고 모아 둔 돈이에요. 제 역할을 했어요 🌰</p>' : ''}</section>`;
}
