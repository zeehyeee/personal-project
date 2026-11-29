// SVG 차트 (라이브러리 없이). 달 막대 최대 12개
import { won } from './fmt.js';

const W = 340;
const label = (f, i) => (f.month === 1 || i === 0 ? `${String(f.year).slice(2)}.${f.month}` : String(f.month));

// 선 그래프. slots 칸(달)마다 값, null 은 빈 칸. series: [{ values, color, dashed, area, dots }]
// marks: [{ i, emoji }] 점 위 이모지, ks: 칸마다 달 키(누르면 그 달로), labels: 칸 아래 글자
export function lineChart({ slots, labels, series, marks = [], ks = [], selectedK = null, yMin = null, yMax = null, fmtY = won, guides = [], height = 190, showMax = true, tips = false }) {
  const H = height;
  const top = 22;
  const bottom = 22;
  const all = series.flatMap((s) => s.values).concat(guides.map((g) => g.v)).filter((v) => v != null);
  let lo = yMin ?? Math.min(...all);
  let hi = yMax ?? Math.max(...all);
  if (hi === lo) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.08;
  if (yMin == null) lo -= pad;
  if (yMax == null) hi += pad;
  const colW = W / slots;
  const x = (i) => colW * (i + 0.5);
  const y = (v) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bottom);
  const base = H - bottom;
  let g = '';
  ks.forEach((k, i) => {
    if (k == null) return;
    g += `<rect class="${tips ? '' : 'col'}" data-k="${k}" x="${colW * i}" y="0" width="${colW}" height="${H}" rx="8" fill="${k === selectedK ? 'var(--primary-50)' : 'transparent'}"/>`;
  });
  for (const gd of guides) g += `<line x1="0" x2="${W}" y1="${y(gd.v)}" y2="${y(gd.v)}" stroke="${gd.color || 'var(--grey-300)'}" stroke-dasharray="3 3"/><text x="2" y="${y(gd.v) - 4}" text-anchor="start" font-size="10" fill="${gd.color || 'var(--grey-500)'}">${gd.label}</text>`;
  for (const s of series) {
    const pts = s.values.map((v, i) => (v == null ? null : [x(i), y(v)])).filter(Boolean);
    if (!pts.length) continue;
    const line = pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
    if (s.area && pts.length > 1) g += `<polygon points="${pts[0][0]},${base} ${line} ${pts.at(-1)[0]},${base}" fill="${s.color}" opacity=".1"/>`;
    g += `<polyline points="${line}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" stroke-linejoin="round" stroke-linecap="round"${s.dashed ? ' stroke-dasharray="4 4"' : ''}/>`;
    if (s.dots) g += pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${i === pts.length - 1 ? 4 : 2.6}" fill="${i === pts.length - 1 ? s.color : '#fff'}" stroke="${s.color}" stroke-width="1.6"/>`).join('');
  }
  const main = series[0].values;
  // tips: 누른 점 위에 금액 (다른 화면으로 넘어가지 않는다)
  if (tips) main.forEach((v, i) => {
    if (v == null) return;
    const tx = Math.min(W - 26, Math.max(26, x(i)));
    g += `<g class="col tipcol"><rect x="${colW * i}" y="0" width="${colW}" height="${H}" fill="transparent"/><text class="tip" x="${tx}" y="${Math.max(12, y(v) - 10)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">${fmtY(v)}</text></g>`;
  });
  for (const m of marks) if (main[m.i] != null) g += `<text x="${x(m.i)}" y="${y(main[m.i]) - 9}" text-anchor="middle" font-size="13">${m.emoji}</text>`;
  labels.forEach((l, i) => { if (l) g += `<text x="${x(i)}" y="${H - 5}" text-anchor="middle" font-size="10.5" fill="${ks[i] != null && ks[i] === selectedK ? 'var(--primary)' : 'var(--grey-500)'}">${l}</text>`; });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">
    <line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="var(--grey-200)"/>${g}
    ${showMax ? `<text x="2" y="11" font-size="10" fill="var(--grey-500)">${fmtY(hi)}</text>` : ''}</svg>`;
}

// 돈 흐름: 위로 넣은 돈(가용자산·장기자산), 아래로 꺼내 쓴 돈, 점은 실제 모은 돈, 막대 위에 그달 이슈 이모지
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
    if (f.spent) g += `<rect x="${x}" y="${y0}" width="${bw}" height="${f.spent * scale}" fill="var(--down)" rx="3"/>`;
    if (f.hasPrev) pts.push([cx, y0 - f.saved * scale]);
    const issue = issues.get(f.k);
    if (issue) g += `<text x="${cx}" y="${Math.min(y0 - h1 - h2, y0 - f.saved * scale) - 8}" text-anchor="middle" font-size="13">${issue.emoji}</text>`;
    g += `<text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="10.5" fill="${on ? 'var(--primary)' : 'var(--grey-500)'}" font-weight="${on ? 700 : 400}">${label(f, i)}</text>`;
    // 막대 위 금액: 누른 막대만
    if (tips) g += `<text class="tip" x="${Math.min(W - 24, Math.max(24, cx))}" y="${y - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">${won(vals[i].reduce((s2, [v]) => s2 + v, 0))}</text>`;
    return `<g class="col${tips ? ' tipcol' : ''}" data-k="${f.k}">${g}</g>`;
  }).join('');
  const line = pts.length > 1 ? `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="var(--grey-900)" stroke-width="1.5" stroke-linejoin="round" opacity=".75"/>` : '';
  const dots = pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="#fff" stroke="var(--grey-900)" stroke-width="1.6"/>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="달마다 돈 흐름">${cols}
    <line x1="0" x2="${W}" y1="${y0}" y2="${y0}" stroke="var(--grey-200)"/>
    <g pointer-events="none">${line}${dots}</g>
    <text x="2" y="11" font-size="10" fill="var(--grey-500)">${won(maxUp)}</text></svg>`;
}

// 값 막대: parts = [[값, 색], …] 를 아래부터 쌓는다
export function stackBars(flows, parts, { selectedK = null, tips = false, showMax = true } = {}) {
  const H = 170;
  const top = tips ? 26 : 18;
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
    // 막대 위 금액: 누른 막대만
    if (tips) g += `<text class="tip" x="${Math.min(W - 24, Math.max(24, cx))}" y="${y - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">${won(vals[i].reduce((s2, [v]) => s2 + v, 0))}</text>`;
    return `<g class="col${tips ? ' tipcol' : ''}" data-k="${f.k}">${g}</g>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img"><line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="var(--grey-200)"/>${cols}
    ${showMax && !tips ? `<text x="2" y="10" font-size="10" fill="var(--grey-500)">${won(max)}</text>` : ''}</svg>`;
}

// 원형(도넛) 그래프: parts = [{ v, color }], 가운데 글자 두 줄
export function donut(parts, { size = 150, thick = 24, center = '', sub = '' } = {}) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.v), 0) || 1;
  const r = (size - thick) / 2;
  const c = 2 * Math.PI * r;
  let off = 0;
  const arcs = parts.filter((p) => p.v > 0).map((p) => {
    const len = (p.v / total) * c;
    const gap = parts.length > 1 ? Math.min(2, len / 3) : 0;
    const el = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${p.color}" stroke-width="${thick}" stroke-dasharray="${Math.max(0, len - gap).toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"/>`;
    off += len;
    return el;
  }).join('');
  return `<svg class="donut" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img">
    <g transform="rotate(-90 ${size / 2} ${size / 2})"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--grey-100)" stroke-width="${thick}"/>${arcs}</g>
    <text x="50%" y="${size / 2 - 3}" text-anchor="middle" font-size="16" font-weight="800" fill="var(--text)">${center}</text>
    <text x="50%" y="${size / 2 + 15}" text-anchor="middle" font-size="11" fill="var(--grey-500)">${sub}</text></svg>`;
}

// 달마다: 모은 돈 막대(위) · 쓴 돈 막대(아래) · 총 모은 돈 점(선으로 잇는다) · 월 목표 점선
// 막대 끝과 점의 차이가 투자 수익. 고른 달은 진하게.
// 누른 것 하나(그 달 모은 돈 / 쓴 돈 / 총 모은 돈)의 숫자만 보인다. 숫자는 맨 위 층에 그려 하이라이트에 가리지 않는다
// items = [{ k, dep, spent, grown } | null] (아직 안 온 달은 null). floor 아래는 잘라서 점 옆에 숫자로
export function monthBars(items, { selectedK = null, goal = null, floor = -1000000 } = {}) {
  const H = 196;
  const top = 30;
  const labelH = 20;
  const xs = items.filter(Boolean);
  const maxUp = Math.max(1, goal || 0, ...xs.map((x) => Math.max(x.dep, x.grown)));
  const maxDown = Math.min(-floor, Math.max(0, ...xs.map((x) => Math.max(x.spent, -x.grown))));
  const plot = H - top - labelH;
  const upH = maxDown ? plot * (maxUp / (maxUp + maxDown)) : plot;
  const scale = upH / maxUp;
  const y0 = top + upH;
  const colW = W / items.length;
  const bw = Math.min(14, colW * 0.42);
  const yv = (v) => y0 - Math.max(v, -maxDown) * scale;
  const tx = (cx) => Math.min(W - 34, Math.max(34, cx));
  let bg = '';
  let marks = '';
  let tips = '';
  const pts = [];
  const tip = (id, x, y, text) => { tips += `<text class="tip" data-tip-id="${id}" x="${tx(x)}" y="${Math.max(11, Math.min(H - 24, y))}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)" stroke="var(--surface)" stroke-width="3" paint-order="stroke">${text}</text>`; };
  items.forEach((x, i) => {
    const cx = colW * (i + 0.5);
    const on = x && x.k === selectedK;
    if (x) {
      if (on) bg += `<rect x="${cx - colW / 2}" y="0" width="${colW}" height="${H - 2}" rx="8" fill="var(--primary-50)"/>`;
      // 누르는 곳: 모은 돈(축 위 칸), 쓴 돈(축 아래 칸). 점은 아래에서 따로
      marks += `<g class="col tipbar" data-tip="d${i}"><rect x="${cx - colW / 2}" y="0" width="${colW}" height="${y0}" fill="transparent"/><rect x="${cx - bw / 2}" y="${yv(x.dep)}" width="${bw}" height="${x.dep * scale}" rx="3" fill="${on ? 'var(--primary)' : 'var(--primary-100)'}"/></g>`;
      tip(`d${i}`, cx, yv(x.dep) - 7, `모은 돈 ${won(x.dep)}`);
      if (x.spent) {
        const hs = Math.min(x.spent, maxDown) * scale;
        marks += `<g class="col tipbar" data-tip="s${i}"><rect x="${cx - colW / 2}" y="${y0}" width="${colW}" height="${H - labelH - y0}" fill="transparent"/><rect x="${cx - bw / 2}" y="${y0 + 1}" width="${bw}" height="${hs}" rx="3" fill="${on ? 'var(--grey-500)' : 'var(--grey-300)'}"/></g>`;
        tip(`s${i}`, cx, y0 - 7, `쓴 돈 −${won(x.spent)}`);
      }
      pts.push({ i, cx, cy: yv(x.grown), on, v: x.grown, cut: x.grown < -maxDown });
    }
    marks += `<text x="${cx}" y="${H - 4}" text-anchor="middle" font-size="10.5" fill="${on ? 'var(--primary)' : 'var(--grey-500)'}" font-weight="${on ? 700 : 400}" pointer-events="none">${i + 1}</text>`;
  });
  const line = pts.length > 1 ? `<polyline points="${pts.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ')}" fill="none" stroke="var(--grey-800)" stroke-width="1.4" stroke-linejoin="round" opacity=".7" pointer-events="none"/>` : '';
  const dots = pts.map((p) => {
    tip(`g${p.i}`, p.cx, p.cy - 10, `총 모은 돈 ${p.v > 0 ? '+' : ''}${won(p.v)}`);
    return `<g class="col tipbar" data-tip="g${p.i}"><circle cx="${p.cx}" cy="${p.cy}" r="10" fill="transparent"/><circle cx="${p.cx}" cy="${p.cy}" r="${p.on ? 4 : 3}" fill="${p.on ? 'var(--grey-900)' : '#fff'}" stroke="var(--grey-900)" stroke-width="1.6"/></g>${p.cut ? `<text x="${Math.min(W - 30, p.cx + 7)}" y="${p.cy + 4}" font-size="9.5" font-weight="700" fill="var(--grey-700)" pointer-events="none">${won(p.v)}</text>` : ''}`;
  }).join('');
  const g = goal ? `<line x1="0" x2="${W}" y1="${yv(goal)}" y2="${yv(goal)}" stroke="var(--grey-400)" stroke-dasharray="3 3" pointer-events="none"/>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="달마다 모은 돈·쓴 돈·총 모은 돈">${bg}${marks}
    <line x1="0" x2="${W}" y1="${y0}" y2="${y0}" stroke="var(--grey-200)" pointer-events="none"/>${g}${line}${dots}<g pointer-events="none">${tips}</g></svg>`;
}
