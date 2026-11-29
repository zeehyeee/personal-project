// 상세(탭) = 그 달: 달 고르기 → 그달 총 모은 돈(올해 누적 선 · 숫자 · 메모) → 쓴 돈 → 계좌별 잔액(가용 · 장기 · 그 외 저축 · 부채)
import { monthFlow, allMonths, ym, fromYm, CAT_COLOR, CAT_NAME } from '../flow.js';
import { emergency } from '../insights.js';
import { won, signed, esc } from '../fmt.js';
import { stackBars, lineChart } from '../chart.js';
import { ICONS, accName } from '../ui.js';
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
    a.spent ? line('쓴 돈', `−${won(a.spent)}`, 'down') : '',
    a.move ? line('옮긴 돈', signed(a.move)) : '',
    other ? line(a.cat === 'save' ? '이자·기타' : '투자 수익', signed(other), other > 0 ? 'up' : 'down') : '',
  ].join('');
  return `<details class="acc">
    <summary><span class="dot" style="background:${a.color || CAT_COLOR[a.cat]}"></span>
      <span class="name">${esc(accName(a))}${a.who !== 'with' ? `<span class="who">${esc(a.who)}</span>` : ''}<small>${a.color ? '쓰려고 모으는 돈' : CAT_NAME[a.cat]}${ret != null ? ` · 수익률 <span class="${ret >= 0 ? 'up' : 'down'}">${ret >= 0 ? '+' : ''}${(ret * 100).toFixed(1)}%</span>` : ''}</small></span>
      <span class="amt">${won(a.bal)}${a.delta ? `<small class="${a.delta > 0 ? 'up' : 'down'}">${signed(a.delta)}</small>` : ''}</span></summary>
    <div class="acc-body">${chart}
      <ul class="rows recon">${rows}<li class="sum"><span class="name">지금 잔액</span><span class="amt">${won(a.bal)}</span></li></ul></div></details>`;
}

function group(state, f, g, title, desc) {
  const list = f.accounts.filter((a) => a.group === g).sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat) || b.bal - a.bal);
  if (!list.length) return '';
  const sum = list.reduce((s, a) => s + a.bal, 0);
  const em = g === 'liquid' ? emergency(f, state.model.settings) : null;
  return `<div class="grp-head"><b>${title}</b><span class="muted">${desc}</span><span class="grp-sum">${won(sum)}</span></div>
    <section class="card list-card">${list.map((a) => accountRow(state, a, f)).join('')}
    ${em?.months != null ? `<p class="list-note">비상금은 필수 고정지출 ${won(em.fixed)} 기준 <b>${em.months.toFixed(1)}개월치</b>예요</p>` : ''}</section>`;
}

// 달 고르기 줄: 달마다 총 모은 돈을 작게
function monthStrip(state) {
  const { months } = state.model;
  return `<div class="chips-row month-strip">${allMonths(months).map((k, i) => {
    const x = monthFlow(months, k);
    const label = x.month === 1 || i === 0 ? `${String(x.year).slice(2)}년 ${x.month}월` : `${x.month}월`;
    return `<button class="mchip" data-action="pick-month" data-k="${k}" aria-pressed="${k === state.k}"><b>${label}</b><small class="${x.grown < 0 ? 'down' : ''}">${signed(x.grown)}</small></button>`;
  }).join('')}</div>`;
}

// 올해 총 모은 돈 누적 선: 고른 달이 어디까지 왔나 (목표가 있으면 점선)
function yearLine(state, f) {
  const { months, settings } = state.model;
  const ks = Array.from({ length: 12 }, (_, i) => (months.has(ym(f.year, i + 1)) ? ym(f.year, i + 1) : null));
  let cum = 0;
  const values = ks.map((k) => (k == null || k > f.k ? null : (cum += monthFlow(months, k).grown)));
  const rest = ks.map((k) => null);
  // 고른 달 뒤로 이미 기록된 달은 흐리게 이어서
  let c2 = cum;
  let started = false;
  ks.forEach((k, i) => {
    if (k === f.k) { rest[i] = cum; started = true; } else if (started && k != null) rest[i] = (c2 += monthFlow(months, k).grown);
  });
  return lineChart({
    slots: 12, height: 140, yMin: Math.min(0, ...values.filter((v) => v != null), ...rest.filter((v) => v != null)), showMax: false,
    labels: Array.from({ length: 12 }, (_, i) => (i + 1 === f.month || [0, 5, 11].includes(i) ? `${i + 1}월` : '')),
    series: [{ values, color: 'var(--primary)', area: true, dots: true, width: 2.2 }, { values: rest, color: 'var(--grey-300)', width: 1.6, dashed: true }],
    ks, selectedK: f.k,
    guides: settings.yearGoal ? [{ v: settings.yearGoal, label: `목표 ${won(settings.yearGoal)}`, color: 'var(--grey-500)' }] : [],
  });
}

export function renderItems(state) {
  const { months, settings } = state.model;
  const f = monthFlow(months, state.k);
  const loan = f.accounts.filter((a) => a.cat === 'loan');
  const total = settings.totalLoan;
  const yearFlows = allMonths(months).filter((x) => Math.floor(x / 12) === f.year && x <= f.k).map((x) => monthFlow(months, x));
  const ytd = yearFlows.reduce((t, x) => t + x.grown, 0);
  return `${monthStrip(state)}
    ${f.missing.length ? `<div class="status"><span>${f.missing.map((m) => esc(m.sub)).slice(0, 3).join(', ')}${f.missing.length > 3 ? ` 외 ${f.missing.length - 3}개` : ''}는 아직 입력 전이에요</span></div>` : ''}
    <section class="card">
      <div class="card-head"><span class="label">${f.month}월 총 모은 돈</span><span>올해 누적 ${won(ytd)}</span></div>
      <div class="big ${f.grown < 0 ? 'down' : ''}">${signed(f.grown)}</div>
      <div class="ytd">${yearLine(state, f)}</div>
      ${numbers(f)}
      ${monthMemo(state, f)}
    </section>
    ${outsCard(state, f)}
    ${group(state, f, 'liquid', '가용자산', '필요하면 꺼낼 수 있는 돈')}
    ${group(state, f, 'locked', '장기자산', '오래 묶어 두고 키우는 돈')}
    ${f.side.length ? `<div class="grp-head"><b>그 외 저축</b><span class="tag">순자산 미포함</span><span class="muted"></span><span class="grp-sum plain">${won(f.sideBal)}</span></div>
      <section class="card list-card">${f.side.map((a) => accountRow(state, { ...a, cat: 'save', color: 'var(--grey-400)' }, f)).join('')}</section>` : ''}
    ${loan.length ? `<div class="grp-head"><b>부채</b><span class="tag">순자산 미포함</span><span class="muted"></span><span class="grp-sum down">${won(f.loanBal)}</span></div>
      <section class="card list-card">${loan.map((a) => `<details class="acc"><summary><span class="dot" style="background:var(--c-loan)"></span>
        <span class="name">${esc(a.sub)}<small>${total ? `갚은 원금 ${won(total - a.bal)} · ${((total - a.bal) / total * 100).toFixed(1)}%` : '대출'}</small></span>
        <span class="amt">${won(a.bal)}${a.repaid ? `<small class="up">−${won(a.repaid)}</small>` : ''}</span></summary>
        <div class="acc-body"><ul class="rows recon">
          <li><span class="name">지난달 잔액</span><span class="amt">${a.prevBal == null ? '—' : won(a.prevBal)}</span></li>
          ${a.repaid ? `<li><span class="name">이번 달 갚은 원금</span><span class="amt up">−${won(a.repaid)}</span></li>` : ''}
          <li class="sum"><span class="name">지금 잔액</span><span class="amt">${won(a.bal)}</span></li></ul></div></details>`).join('')}</section>` : ''}
    ${f.missing.length ? '' : `<button class="more" style="background:var(--surface);margin-top:16px" data-action="open-report" data-k="${f.k}">${f.month}월 리포트 보기 ${ICONS.chev}</button>`}`;
}
