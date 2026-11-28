// SVG 차트 (라이브러리 없이). 달 막대 최대 12개
import { won } from './fmt.js';

const W = 340;
const label = (f, i) => (f.month === 1 || i === 0 ? `${String(f.year).slice(2)}.${f.month}` : String(f.month));

// 돈 흐름: 위로 넣은 돈(쓸 수 있는 돈·묶인 돈), 아래로 꺼내 쓴 돈, 점은 실제 모은 돈, 막대 위에 그달 이슈 이모지
export function flowBars(flows, { selectedK = null, issues = new Map() } = {}) {
  const H = 210;
  const top = 30;
  const labelH = 22;
  const maxUp = Math.max(1, ...flows.map((f) => Math.max(f.deposit, f.saved)));
  const maxDown = Math.max(0, ...flows.map((f) => f.spent));
  const plot = H - top - labelH;
  const upH = maxDown ? plot * (maxUp / (maxUp + maxDown)) : plot;
  const scale = upH / maxUp;
  const y0 = top + upH;
  const colW = W / Math.max(flows.length, 6);
  const bw = Math.min(16, colW * 0.56);
  const pts = [];
  const cols = flows.map((f, i) => {
    const cx = colW * (i + 0.5);
    const x = cx - bw / 2;
    const on = f.k === selectedK;
    const liquid = f.accounts.filter((a) => a.group === 'liquid').reduce((s, a) => s + a.dep, 0);
    const locked = f.deposit - liquid;
    const h1 = liquid * scale;
    const h2 = locked * scale;
    let g = `<rect x="${cx - colW / 2}" y="0" width="${colW}" height="${H}" rx="8" fill="${on ? 'var(--primary-50)' : 'transparent'}"/>`;
    g += `<rect x="${x}" y="${y0 - h2}" width="${bw}" height="${h2}" fill="var(--c-house)" rx="3"/>`;
    g += `<rect x="${x}" y="${y0 - h2 - h1}" width="${bw}" height="${h1}" fill="var(--c-save)" rx="3"/>`;
    if (f.spent) {
      const un = (f.spent - f.spentPlanned) * scale;
      g += `<rect x="${x}" y="${y0}" width="${bw}" height="${un}" fill="var(--down)" rx="3"/>`;
      g += `<rect x="${x}" y="${y0 + un}" width="${bw}" height="${f.spentPlanned * scale}" fill="var(--plan)" rx="3"/>`;
    }
    if (f.hasPrev) pts.push([cx, y0 - f.saved * scale]);
    const issue = issues.get(f.k);
    if (issue) g += `<text x="${cx}" y="${Math.min(y0 - h1 - h2, y0 - f.saved * scale) - 8}" text-anchor="middle" font-size="13">${issue.emoji}</text>`;
    g += `<text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="10.5" fill="${on ? 'var(--primary)' : 'var(--grey-500)'}" font-weight="${on ? 700 : 400}">${label(f, i)}</text>`;
    return `<g class="col" data-k="${f.k}">${g}</g>`;
  }).join('');
  const line = pts.length > 1 ? `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="var(--grey-900)" stroke-width="1.5" stroke-linejoin="round" opacity=".75"/>` : '';
  const dots = pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="#fff" stroke="var(--grey-900)" stroke-width="1.6"/>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="달마다 돈 흐름">${cols}
    <line x1="0" x2="${W}" y1="${y0}" y2="${y0}" stroke="var(--grey-200)"/>
    <g pointer-events="none">${line}${dots}</g>
    <text x="2" y="11" font-size="10" fill="var(--grey-500)">${won(maxUp)}</text></svg>`;
}

// 값 막대: parts = [[값, 색], …] 를 아래부터 쌓는다
export function stackBars(flows, parts, { selectedK = null } = {}) {
  const H = 170;
  const top = 18;
  const labelH = 22;
  const vals = flows.map((f) => parts(f));
  const max = Math.max(1, ...vals.map((p) => p.reduce((s, [v]) => s + Math.max(0, v), 0)));
  const colW = W / Math.max(flows.length, 6);
  const bw = Math.min(18, colW * 0.56);
  const scale = (H - top - labelH) / max;
  const base = H - labelH;
  const cols = flows.map((f, i) => {
    const cx = colW * (i + 0.5);
    const on = f.k === selectedK;
    let y = base;
    let g = `<rect x="${cx - colW / 2}" y="0" width="${colW}" height="${H}" rx="8" fill="${on ? 'var(--primary-50)' : 'transparent'}"/>`;
    for (const [v, color] of vals[i]) {
      const h = Math.max(0, v) * scale;
      y -= h;
      g += `<rect x="${cx - bw / 2}" y="${y}" width="${bw}" height="${h}" fill="${color}" rx="3"/>`;
    }
    g += `<text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="10.5" fill="${on ? 'var(--primary)' : 'var(--grey-500)'}" font-weight="${on ? 700 : 400}">${label(f, i)}</text>`;
    return `<g class="col" data-k="${f.k}">${g}</g>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img"><line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="var(--grey-200)"/>${cols}
    <text x="2" y="10" font-size="10" fill="var(--grey-500)">${won(max)}</text></svg>`;
}
