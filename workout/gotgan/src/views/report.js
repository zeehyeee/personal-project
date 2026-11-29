// 월간 리포트 (한 단계 아래 화면): 한 문장 → 숫자 3개 → 잘한 점 / 살펴볼 점 / 다음 달 → 복사
import { report } from '../insights.js';
import { won, signed, esc } from '../fmt.js';
import { ICONS } from '../ui.js';

const list = (items, k) => `<ul class="points">${items.map((p) => `<li><span class="e">${p.emoji}</span><span class="t">${esc(p.text)}${p.needReason ? `<button data-action="open-month" data-k="${k}">사유 남기기 ›</button>` : ''}</span></li>`).join('')}</ul>`;

// AI와 상의할 때 붙여넣을 리포트 텍스트
export function reportText(model, k) {
  const r = report(model, k);
  const f = r.f;
  const lines = [`[바다네 곳간 ${f.year}년 ${f.month}월 리포트]`, r.title, '',
    `총 모은 돈 ${signed(f.grown)} = 모은 돈 ${won(f.deposit)} + 투자 수익 ${signed(f.profit)} − 쓴 돈 ${won(f.spent)}`,
    `순자산 ${won(f.netWorth)}${f.netChange != null ? ` (지난달 대비 ${signed(f.netChange)})` : ''}${r.rate != null ? ` · 저축률 ${(r.rate * 100).toFixed(0)}%` : ''}`];
  for (const [t, items] of [['잘한 점', r.good], ['살펴볼 점', r.look], ['다음 달', r.next]]) if (items.length) lines.push('', t, ...items.map((p) => `- ${p.text}`));
  return lines.join('\n');
}

export function renderReport(state) {
  const r = report(state.model, state.k);
  const f = r.f;
  const vsAvg = r.avg == null || !f.hasPrev ? null : f.grown - r.avg;
  const sections = [
    r.good.length ? `<p class="sec-label">👍 잘한 점</p>${list(r.good, f.k)}` : '',
    r.look.length ? `<p class="sec-label">👀 살펴볼 점</p>${list(r.look, f.k)}` : '',
    r.next.length ? `<p class="sec-label">🎯 다음 달엔</p>${list(r.next, f.k)}` : '',
  ].join('');
  return `
    ${f.missing.length ? `<div class="status"><span>✍️ ${f.month}월은 아직 입력 중이라 리포트가 바뀔 수 있어요</span></div>` : ''}
    <section class="card rp-hero">
      <span class="rp-pet">🐿️</span>
      <p class="rp-title">${esc(r.title)}</p>
      <div class="rp-nums">
        <div><div class="mval">${signed(f.grown)}</div><span class="mlabel">총 모은 돈</span></div>
        <div><div class="mval ${vsAvg == null ? '' : vsAvg >= 0 ? 'up' : 'down'}">${vsAvg == null ? '—' : signed(vsAvg)}</div><span class="mlabel">최근 평균 대비</span></div>
        <div><div class="mval">${r.rate != null ? `${(r.rate * 100).toFixed(0)}%` : r.streak ? `${r.streak}개월` : '—'}</div><span class="mlabel">${r.rate != null ? '저축률' : '연속 목표 달성'}</span></div>
      </div>
    </section>
    ${sections ? `<section class="card">${sections}</section>` : ''}
    <button class="more primary" data-action="copy-report" data-k="${f.k}">🤖 AI와 상의하기 · 리포트 복사</button>
    <button class="more" style="background:var(--surface)" data-action="open-month" data-k="${f.k}">${f.month}월 자세히 보기 ${ICONS.chev}</button>`;
}
