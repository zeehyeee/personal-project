// 금액 표기: 1억 이상은 억(소수 둘째), 1만 이상은 만, 그 아래는 원
export function won(n, { sign = false } = {}) {
  if (n == null || Number.isNaN(n)) return '—';
  const s = sign ? (n > 0 ? '+' : n < 0 ? '−' : '') : n < 0 ? '−' : '';
  const a = Math.abs(n);
  let body;
  if (a >= 1e8) body = `${(a / 1e8).toFixed(2).replace(/\.?0+$/, '')}억`;
  else if (a >= 1e4) body = `${Math.round(a / 1e4).toLocaleString('ko-KR')}만`;
  else body = `${Math.round(a).toLocaleString('ko-KR')}원`;
  return s + body;
}
export const signed = (n) => won(n, { sign: true });
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
