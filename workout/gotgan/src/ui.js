// 화면 공통 조각: 아이콘, 도토리 상태 아이콘, 펼치기, 목표 고리
import { esc } from './fmt.js';

const svg = (d, { size = 22, sw = 1.8, extra = '' } = {}) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;

export const ICONS = {
  home: svg('<path class="fillable" d="M12 21c-4 0-6.5-3-6.5-7.2V12h13v1.8C18.5 18 16 21 12 21z"/><path d="M4 11.5C4 8.4 7.6 6.5 12 6.5s8 1.9 8 5c0 .3-.2.5-.5.5h-15c-.3 0-.5-.2-.5-.5zM12 6.5c0-1.6.6-2.8 2-3.7"/>'),
  report: svg('<rect class="fillable-not" x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>'),
  trend: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />'),
  assets: svg('<rect x="3" y="6.5" width="18" height="13" rx="2.5"/><path d="M3 10.5h18M16.5 15h1.5M7 6.5V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.5"/>'),
  check: svg('<path d="M12 3l7 3v5.5c0 4.2-3 7.7-7 9.5-4-1.8-7-5.3-7-9.5V6l7-3z"/><path d="M9 12l2.2 2.2L15.5 10"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  pencil: svg('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>', { size: 18, sw: 1.8 }),
  back: svg('<path d="M15 5l-7 7 7 7"/>', { size: 24, sw: 2 }),
  prev: svg('<path d="M15 5l-7 7 7 7"/>', { size: 20, sw: 2 }),
  next: svg('<path d="M9 5l7 7-7 7"/>', { size: 20, sw: 2 }),
  chev: svg('<path d="M9 5l7 7-7 7"/>', { size: 18, sw: 2 }),
  down: svg('<path d="M6 9l6 6 6-6"/>', { size: 18, sw: 2 }),
};

// 도토리: full(목표 달성) / empty(미달) / pending(입력 중) / none(기록 없음)
export function acorn(kind = 'full') {
  const cap = kind === 'full' ? 'var(--acorn-cap)' : kind === 'empty' ? 'var(--grey-400)' : 'var(--grey-300)';
  const nut = kind === 'full' ? 'var(--primary)' : 'none';
  const line = kind === 'full' ? 'none' : kind === 'empty' ? 'var(--grey-400)' : 'var(--grey-300)';
  const dash = kind === 'pending' ? ' stroke-dasharray="2.4 2.2"' : '';
  return `<svg class="acorn" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M16 29c-5.2 0-8.6-4-8.6-9.6V18h17.2v1.4C24.6 25 21.2 29 16 29z" fill="${nut}" stroke="${line}" stroke-width="1.6"${dash}/>
    ${kind === 'full' ? '<path d="M11.6 21.5c.6 2.6 2.1 4.5 4.2 5.3" fill="none" stroke="#F3A36F" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>' : ''}
    <path d="M6 17.4C6 13.4 10.5 10.8 16 10.8s10 2.6 10 6.6c0 .8-.6 1.4-1.4 1.4H7.4C6.6 18.8 6 18.2 6 17.4z" fill="${kind === 'none' ? 'none' : cap}" stroke="${kind === 'none' ? 'var(--grey-300)' : 'none'}" stroke-width="1.4"/>
    <path d="M16 10.8c0-2.4.9-4.2 2.9-5.5" fill="none" stroke="${kind === 'none' ? 'var(--grey-300)' : cap}" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}

export function fold({ title, sum = '', open = false, inner = false, id = '' }, body) {
  return `<details class="fold${inner ? ' inner' : ''}"${open ? ' open' : ''}${id ? ` data-fold="${esc(id)}"` : ''}>
    <summary><h2>${String(title).replace(/^(\p{Extended_Pictographic}\S*) /u, '<span class="fe">$1</span>')}</h2><span class="sum">${sum}</span><span class="chev">${ICONS.down}</span></summary>
    <div class="fold-body">${body}</div></details>`;
}

// 목표 고리 (체육관 목표 배지와 같은 모양)
export function ring(p, icon, color = 'var(--primary)') {
  const r = 24;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, p));
  return `<span class="gring" style="--c:${color}"><svg viewBox="0 0 56 56"><circle class="track" cx="28" cy="28" r="${r}"/>${v > 0 && v < 1 ? `<circle class="arc" cx="28" cy="28" r="${r}" stroke-dasharray="${(c * v).toFixed(1)} ${c.toFixed(1)}"/>` : ''}</svg><span class="gicon">${icon}</span></span>`;
}

// 주체 꼬리표: 함께(회색) · 사람마다 다른 색. 꼬리표가 있으니 이름 속 괄호((함께)·(지혜))는 뺀다
const WHO_COLORS = ['who-a', 'who-b', 'who-c', 'who-d'];
let whoSeen = [];
// 데이터에 나오는 사람들을 이름순으로 정해 두면 어느 화면에서든 같은 색
export function setWhoOrder(names) { whoSeen = [...new Set(names)].filter((n) => n && n !== 'with' && n !== '함께').sort(); }
export function whoTag(who) {
  if (!who || who === 'with' || who === '함께') return '<span class="who">함께</span>';
  if (!whoSeen.includes(who)) whoSeen.push(who);
  return `<span class="who ${WHO_COLORS[whoSeen.indexOf(who) % WHO_COLORS.length]}">${esc(who)}</span>`;
}
export function accName(a) {
  const who = !a.who || a.who === 'with' ? '함께' : a.who;
  return a.sub.replace(new RegExp(`\\s*\\(${who.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`), '').trim() || a.sub;
}
