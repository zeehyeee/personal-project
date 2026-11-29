// 상세(탭) = 그 달: 달 고르기 → 그달 총 모은 돈(올해 누적 선 · 숫자 · 메모) → 쓴 돈 → 계좌별 잔액(가용 · 장기 · 그 외 저축). 부채는 홈의 대출에서
import { monthFlow, allMonths, ym, fromYm, CAT_COLOR, CAT_NAME } from '../flow.js';
import { emergency } from '../insights.js';
import { bigWon, won, signed, esc } from '../fmt.js';
import { stackBars, monthBars } from '../chart.js';
import { ICONS, accName, whoTag } from '../ui.js';
import { numbers, monthMemo, outsCard } from './month.js';

const ORDER = ['save', 'stock', 'pension', 'house'];

function history(months, key, k) {
  return allMonths(months).filter((x) => x <= k).slice(-12)
    .map((x) => ({ k: x, ...fromYm(x), acc: months.get(x).get(key) }))
    .filter((h) => h.acc);
}

// 계좌를 펼치면: 지난달 잔액 + 넣은 돈 − 쓴 돈 ± 옮긴 돈 ± 투자 수익·이자 = 지금 잔액 (항상 맞아떨어진다)
function accountRow(state, a, f) {
  const { months } = state.model;
  const h = history(months, a.key, f.k);
  const ret = a.principal > 0 && a.principal !== a.bal && (a.cat === 'stock' || a.cat === 'pension') ? (a.bal - a.principal) / a.principal : null;
  const chart = h.length > 1 ? stackBars(h.map((x) => ({ k: x.k, year: x.year, month: x.month })), (x) => [[months.get(x.k).get(a.key).bal, a.color || CAT_COLOR[a.cat]]], { selectedK: f.k, tips: true }) : '';
  const prev = a.prevBal ?? 0;
  const other = a.bal - prev - a.dep + a.spent - a.move;
  const line = (name, v, cls = '') => `<li><span class="name">${name}</span><span class="amt ${cls}">${v}</span></li>`;
  const rows = [
    line(a.prevBal == null ? '지난달 잔액 (새 계좌)' : '지난달 잔액', won(prev)),
    a.dep ? line('넣은 돈', `+${won(a.dep)}`) : '',
    a.spent ? line('쓴 돈', `−${won(a.spent)}`) : '',
    a.move ? line('옮긴 돈', signed(a.move)) : '',
    other ? line(a.cat === 'save' ? '이자·기타' : '투자 수익', signed(other)) : '',
  ].join('');
  // 이름과 겹치는 종류(주식 → 주식)나 블록 설명과 겹치는 말은 빼고, 수익률은 있을 때만
  const kind = a.color || accName(a).includes(CAT_NAME[a.cat]) ? '' : CAT_NAME[a.cat];
  const sub = [kind, ret != null ? `수익률 ${ret >= 0 ? '+' : ''}${(ret * 100).toFixed(1)}%` : ''].filter(Boolean).join(' · ');
  return `<details class="acc">
    <summary><span class="dot" style="background:${a.color || CAT_COLOR[a.cat]}"></span>
      <span class="name">${esc(accName(a))}${whoTag(a.who)}${sub ? `<small>${sub}</small>` : ''}</span>
      <span class="amt">${won(a.bal)}${a.delta ? `<small>${signed(a.delta)}</small>` : ''}</span></summary>
    <div class="acc-body">${chart}
      <ul class="rows recon">${rows}</ul></div></details>`;
}

// 카드 안 맨 위: 합계(왼쪽, 크게) + 설명 한 줄. 블록 위에는 이름만 둔다
export const blockHead = (sum, desc) => `<div class="blk-head"><b>${sum}</b><span>${desc}</span></div>`;

function group(state, f, g, title, desc) {
  const list = f.accounts.filter((a) => a.group === g).sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat) || b.bal - a.bal);
  if (!list.length) return '';
  const sum = list.reduce((s, a) => s + a.bal, 0);
  const em = g === 'liquid' ? emergency(f, state.model.settings) : null;
  return `<div class="grp-head"><b>${title}</b></div>
    <section class="card list-card">${blockHead(won(sum), `${desc} · ${list.length}개`)}${list.map((a) => accountRow(state, a, f)).join('')}
    ${em?.months != null ? `<p class="list-note">비상금은 필수 고정지출 ${won(em.fixed)} 기준 <b>${em.months.toFixed(1)}개월치</b>예요</p>` : ''}</section>`;
}

// 달 고르기 줄: 달마다 총 모은 돈을 작게
function monthStrip(state) {
  const { months } = state.model;
  return `<div class="chips-row month-strip">${allMonths(months).map((k, i) => {
    const x = monthFlow(months, k);
    const label = x.month === 1 || i === 0 ? `${String(x.year).slice(2)}년 ${x.month}월` : `${x.month}월`;
    return `<button class="mchip" data-action="pick-month" data-k="${k}" aria-pressed="${k === state.k}"><b>${label}</b><small>${won(x.deposit)}</small></button>`;
  }).join('')}</div>`;
}

// 올해 달마다 모은 돈(위)·쓴 돈(아래) 막대: 쓴 돈이 생긴 달에도 꾸준히 모은 게 보이게. 누적은 홈 올해 카드에
function yearBars(state, f) {
  const { months, settings } = state.model;
  const items = Array.from({ length: 12 }, (_, i) => {
    const k = ym(f.year, i + 1);
    if (!months.has(k)) return null;
    const x = monthFlow(months, k);
    return { k, month: i + 1, up: x.deposit, down: x.spent };
  });
  return monthBars(items, { selectedK: f.k, goal: settings.monthGoal || null });
}

export function renderItems(state) {
  const { months, settings } = state.model;
  const f = monthFlow(months, state.k);
  const yearFlows = allMonths(months).filter((x) => Math.floor(x / 12) === f.year && x <= f.k).map((x) => monthFlow(months, x));
  const ytd = yearFlows.reduce((t, x) => t + x.deposit, 0);
  return `${monthStrip(state)}
    ${f.missing.length ? `<div class="status"><span>${f.missing.map((m) => esc(m.sub)).slice(0, 3).join(', ')}${f.missing.length > 3 ? ` 외 ${f.missing.length - 3}개` : ''}는 아직 입력 전이에요</span></div>` : ''}
    <section class="card">
      <div class="eyebrow">${f.month}월 모은 돈 <span>올해 ${won(ytd)}</span></div>
      <div class="big">${bigWon(won(f.deposit))}</div>
      <div class="ytd">${yearBars(state, f)}</div>
      <div class="legend"><span><i class="lsq" style="background:var(--primary)"></i>모은 돈</span><span><i class="lsq" style="background:var(--grey-400)"></i>쓴 돈</span>${settings.monthGoal ? `<span><i class="ldash"></i>월 목표 ${won(settings.monthGoal)}</span>` : ''}</div>
      ${numbers(f)}
      ${monthMemo(state, f)}
    </section>
    ${outsCard(state, f)}
    ${group(state, f, 'liquid', '가용자산', '필요하면 꺼낼 수 있는 돈')}
    ${group(state, f, 'locked', '장기자산', '오래 묶어 두고 키우는 돈')}
    ${f.side.length ? `<div class="grp-head"><b>그 외 저축</b></div>
      <section class="card list-card">${blockHead(won(f.sideBal), '쓰려고 모으는 돈 · 순자산 미포함')}${f.side.map((a) => accountRow(state, { ...a, cat: 'save', color: 'var(--grey-400)' }, f)).join('')}</section>` : ''}

`;
}
