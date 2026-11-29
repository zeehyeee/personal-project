// 그 달 돌아보기 (한 단계 아래 화면): 총 모은 돈과 브리지(모은 돈 → 투자 수익 → 쓴 돈 → 총 모은 돈) → 쓴 돈과 사유 → 펼치기(모은 돈 내역) → 한 줄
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

// 브리지: 모은 돈 → 투자 수익 → 쓴 돈 → 총 모은 돈. 기둥마다 한 가지 값만
function bridge(f) {
  const L1 = f.deposit;
  const L2 = L1 + f.profit;
  const L3 = f.grown;
  const lo = Math.min(0, L1, L2, L3);
  const hi = Math.max(1, L1, L2, L3);
  const H = 170;
  const top = 26;
  const base = H - 6;
  const y = (v) => top + (1 - (v - lo) / (hi - lo)) * (base - top);
  const W = 340;
  const colW = W / 4;
  const bw = 46;
  const hatch = (id, c1, c2) => `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="8" fill="${c1}"/><rect x="4" width="4" height="8" fill="${c2}"/></pattern>`;
  const cols = [
    { a: 0, b: L1, fill: 'var(--c-save)', label: signed(f.deposit), cls: '' },
    { a: L1, b: L2, fill: f.profit >= 0 ? 'var(--c-stock)' : 'url(#hl)', label: f.profit ? signed(f.profit) : '0', cls: f.profit > 0 ? 'up' : f.profit < 0 ? 'down' : '' },
    { a: L2, b: L3, fill: 'url(#hs)', label: f.spent ? `−${won(f.spent)}` : '0', cls: f.spent ? 'down' : '' },
    { a: 0, b: L3, fill: 'var(--grey-900)', label: signed(f.grown), cls: '' },
  ];
  let g = '';
  cols.forEach((c, i) => {
    const x = colW * (i + 0.5) - bw / 2;
    const y1 = y(Math.max(c.a, c.b));
    const h = Math.max(2, Math.abs(y(c.a) - y(c.b)));
    g += `<rect x="${x}" y="${y1}" width="${bw}" height="${h}" rx="6" fill="${c.fill}"/>`;
    g += `<text x="${colW * (i + 0.5)}" y="${y1 - 7}" text-anchor="middle" font-size="12.5" font-weight="700" class="${c.cls}" fill="currentColor">${c.label}</text>`;
    if (i < 3) {
      const lv = [L1, L2, L3][i];
      g += `<line x1="${x + bw}" x2="${colW * (i + 1.5) - bw / 2}" y1="${y(lv)}" y2="${y(lv)}" stroke="var(--grey-400)" stroke-dasharray="3 3"/>`;
    }
  });
  return `<svg class="chart bridge" viewBox="0 0 ${W} ${H}" role="img" aria-label="모은 돈, 투자 수익, 쓴 돈, 총 모은 돈">
    <defs>${hatch('hs', 'var(--down)', '#f9b4ba')}${hatch('hl', 'var(--c-stock)', '#f6c9a6')}</defs>
    <line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--grey-200)"/>${g}</svg>
    <div class="bridge-labels"><span>모은 돈</span><span>투자 수익</span><span>쓴 돈</span><b>총 모은 돈</b></div>`;
}

// 필요한 달에만 한 문장: 쓴 돈이 있거나 투자 수익이 모은 돈의 10%를 넘을 때
function bridgeSay(state, f) {
  if (!f.spent && Math.abs(f.profit) < f.deposit * 0.1) return '';
  const out = f.accounts.filter((a) => a.spent > 0).sort((a, b) => b.spent - a.spent)[0];
  const reason = out ? reasonOf(state.model.memos, f, out) : '';
  const parts = [`${won(f.deposit)} 모으고`];
  if (f.spent) parts.push(`${reason ? `${reason}로 ` : ''}${won(f.spent)} 썼${f.profit > 0 ? '지만' : '고'}`);
  if (f.profit) parts.push(`투자 수익 ${signed(f.profit)}${f.profit > 0 ? '으로' : '까지 더해'}`);
  return `<p class="say-box">${parts.join(', ')} 총 ${won(f.grown)} 모았어요</p>`;
}

function outsCard(state, f) {
  const outs = f.accounts.filter((a) => a.spent > 0).sort((a, b) => b.spent - a.spent);
  if (!outs.length) return `<section class="card"><h2>쓴 돈</h2><p class="empty-note" style="margin-top:8px">이번 달은 쓴 돈이 없어요 🌰</p></section>`;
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
      <div><div class="k">가용자산</div><div class="v ${f.liquid.saved < 0 ? 'down' : ''}">${signed(f.liquid.saved)}</div><div class="s">이번 달 늘어난 만큼</div></div>
      <div><div class="k">장기자산</div><div class="v">${signed(f.locked.saved)}</div><div class="s">이번 달 늘어난 만큼</div></div></div>` : '';
  return fold({ title: '모은 돈 내역', sum: `가용 ${won(sumOf('liquid'))} · 장기 ${won(sumOf('locked'))}` },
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
  const { months } = state.model;
  const f = monthFlow(months, state.k);
  const side = f.side.length ? `<p class="muted" style="margin-top:12px">✈️ 따로 보는 통장: ${f.side.map((a) => `${esc(a.sub)} +${won(a.dep)}${a.spent ? ` · 쓴 돈 ${won(a.spent)}` : ''}`).join(' / ')}</p>` : '';
  return `
    ${f.missing.length ? `<div class="status"><span>✍️ ${f.missing.map((m) => esc(m.sub)).slice(0, 3).join(', ')}${f.missing.length > 3 ? ` 외 ${f.missing.length - 3}개` : ''}는 아직 입력 전이에요</span></div>` : ''}
    ${!f.hasPrev ? '<div class="status"><span>🌱 기록 첫 달이라 쓴 돈은 다음 달부터 계산돼요</span></div>' : ''}
    <section class="card">
      <div class="card-head"><h2>${f.month}월 총 모은 돈</h2><span>순자산 ${won(f.netWorth)}</span></div>
      <div class="big ${f.grown < 0 ? 'down' : ''}">${signed(f.grown)}</div>
      <div style="margin-top:8px">${bridge(f)}</div>
      ${bridgeSay(state, f)}
      ${side}
    </section>
    ${f.hasPrev ? outsCard(state, f) : ''}
    ${intoFold(f)}
    ${issueCard(state, f)}
    <button class="more" style="background:var(--surface)" data-action="open-report" data-k="${f.k}">${f.month}월 리포트 보기 ${ICONS.chev}</button>`;
}
