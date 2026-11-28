// SVG 차트 (라이브러리 없이)
import { won } from './fmt.js';

const W = 340;

// 한 해 돈 흐름: 위로 넣은 돈(쓸 수 있는 돈·묶인 돈), 아래로 꺼내 쓴 돈, 점은 실제 모은 돈. 그달 이슈 이모지를 막대 위에
export function timeline(flows, { year, selected, issues }) {
  const H = 210;
  const top = 34;
  const labelH = 22;
  const byMonth = new Map(flows.map((f) => [f.month, f]));
  const maxUp = Math.max(1, ...flows.map((f) => Math.max(f.deposit, f.saved)));
  const maxDown = Math.max(...flows.map((f) => f.spent), 0);
  const plot = H - top - labelH;
  const upH = maxDown ? plot * (maxUp / (maxUp + maxDown)) : plot;
  const scale = upH / maxUp;
  const y0 = top + upH;
  const colW = W / 12;
  const bw = Math.min(16, colW * 0.56);
  const cols = [];
  const pts = [];
  for (let m = 1; m <= 12; m++) {
    const f = byMonth.get(m);
    const cx = colW * (m - 0.5);
    const x = cx - bw / 2;
    const on = m === selected;
    let g = `<rect class="hit" x="${cx - colW / 2}" y="0" width="${colW}" height="${H}" fill="${on ? 'rgba(212,96,26,.07)' : 'transparent'}" rx="8"/>`;
    if (f) {
      const liquidDep = f.accounts.filter((a) => a.group === 'liquid').reduce((s, a) => s + a.dep, 0);
      const lockedDep = f.deposit - liquidDep;
      const h1 = liquidDep * scale;
      const h2 = lockedDep * scale;
      g += `<rect x="${x}" y="${y0 - h2}" width="${bw}" height="${h2}" fill="var(--c-house)" opacity=".55" rx="3"/>`;
      g += `<rect x="${x}" y="${y0 - h2 - h1}" width="${bw}" height="${h1}" fill="var(--c-save)" rx="3"/>`;
      if (f.spent) {
        const planned = f.spentPlanned * scale;
        const unplanned = (f.spent - f.spentPlanned) * scale;
        g += `<rect x="${x}" y="${y0}" width="${bw}" height="${unplanned}" fill="var(--red)" rx="3"/>`;
        g += `<rect x="${x}" y="${y0 + unplanned}" width="${bw}" height="${planned}" fill="var(--plan)" rx="3"/>`;
      }
      if (f.hasPrev) pts.push([cx, y0 - f.saved * scale]);
      const issue = issues.get(m);
      if (issue) g += `<text x="${cx}" y="${Math.min(y0 - (lockedDep + liquidDep) * scale, y0 - f.saved * scale) - 8}" text-anchor="middle" font-size="13">${issue.emoji}</text>`;
    }
    g += `<text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="10.5" fill="${on ? 'var(--orange)' : 'var(--t3)'}" font-weight="${on ? 700 : 400}">${m}</text>`;
    cols.push(`<g class="col" data-month="${m}">${g}</g>`);
  }
  const line = pts.length > 1 ? `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="var(--t1)" stroke-width="1.5" stroke-linejoin="round" opacity=".7"/>` : '';
  const dots = pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="var(--card)" stroke="var(--t1)" stroke-width="1.6"/>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${year}년 월별 돈 흐름">
    ${cols.join('')}
    <line x1="0" x2="${W}" y1="${y0}" y2="${y0}" stroke="var(--s2)"/>
    <g pointer-events="none">${line}${dots}</g>
    <text x="2" y="12" font-size="10" fill="var(--t3)">${won(maxUp)}</text>
  </svg>`;
}

// 자산 추이: 달마다 쓸 수 있는 돈 + 묶인 돈 쌓은 막대
export function worthTrend(flows) {
  const H = 150;
  const top = 18;
  const labelH = 20;
  const list = flows.slice(-12);
  const max = Math.max(1, ...list.map((f) => f.netWorth));
  const colW = W / Math.max(list.length, 6);
  const bw = Math.min(18, colW * 0.55);
  const scale = (H - top - labelH) / max;
  const base = H - labelH;
  const bars = list.map((f, i) => {
    const cx = colW * (i + 0.5);
    const hl = f.liquid.bal * scale;
    const hk = f.locked.bal * scale;
    return `<rect x="${cx - bw / 2}" y="${base - hk}" width="${bw}" height="${hk}" fill="var(--c-house)" opacity=".55" rx="3"/>
      <rect x="${cx - bw / 2}" y="${base - hk - hl}" width="${bw}" height="${hl}" fill="var(--c-save)" rx="3"/>
      <text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="10" fill="var(--t3)">${f.month === 1 ? `${String(f.year).slice(2)}.1` : f.month}</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="자산 추이">
    <line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="var(--s2)"/>${bars}
    <text x="2" y="10" font-size="10" fill="var(--t3)">${won(max)}</text>
  </svg>`;
}
