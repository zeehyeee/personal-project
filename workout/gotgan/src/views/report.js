// 리포트 (월간 성적표): 한 문장 → 숫자 3개 → 잘한 점 / 살펴볼 점 / 다음 달 제안
import { allMonths, fromYm } from '../flow.js';
import { report } from '../insights.js';
import { won, signed, esc } from '../fmt.js';
import { ICONS } from '../ui.js';

const list = (items) => `<ul class="points">${items.map((p) => `<li><span class="e">${p.emoji}</span><span class="t">${esc(p.text)}${p.needReason ? '<button data-action="open-month" data-k="__K__">사유 남기기 ›</button>' : ''}</span></li>`).join('')}</ul>`;

export function renderReport(state) {
  const ks = allMonths(state.model.months);
  const r = report(state.model, state.k);
  const f = r.f;
  const vsAvg = r.avg == null || !f.hasPrev ? null : f.saved - r.avg;
  const sections = [
    r.good.length ? `<p class="sec-label">👍 잘한 점</p>${list(r.good)}` : '',
    r.look.length ? `<p class="sec-label">👀 살펴볼 점</p>${list(r.look)}` : '',
    r.next.length ? `<p class="sec-label">🎯 다음 달엔</p>${list(r.next)}` : '',
  ].join('').replaceAll('__K__', String(f.k));
  const { year, month } = fromYm(state.k);
  return `
    <div class="nav"><button class="icon-btn" data-action="month" data-d="-1" ${state.k <= ks[0] ? 'disabled' : ''} aria-label="이전 달">${ICONS.prev}</button>
      <b>${year}년 ${month}월 리포트</b>
      <button class="icon-btn" data-action="month" data-d="1" ${state.k >= ks.at(-1) ? 'disabled' : ''} aria-label="다음 달">${ICONS.next}</button></div>
    ${f.missing.length ? `<div class="status"><span>✍️ ${f.month}월은 아직 입력 중이라 리포트가 바뀔 수 있어요</span></div>` : ''}
    <section class="card rp-hero">
      <span class="rp-pet">🐿️</span>
      <p class="rp-title">${esc(r.title)}</p>
      <div class="rp-nums">
        <div><div class="mval">${won(f.saved)}</div><span class="mlabel">실제 모은 돈</span></div>
        <div><div class="mval ${vsAvg == null ? '' : vsAvg >= 0 ? 'up' : 'down'}">${vsAvg == null ? '—' : signed(vsAvg)}</div><span class="mlabel">최근 평균 대비</span></div>
        <div><div class="mval">${r.streak ? `${r.streak}개월` : '—'}</div><span class="mlabel">연속 목표 달성</span></div>
      </div>
    </section>
    ${sections ? `<section class="card">${sections}</section>` : ''}
    <button class="more" style="background:var(--surface)" data-action="open-month" data-k="${f.k}">${f.month}월 자세히 보기 ${ICONS.chev}</button>`;
}
