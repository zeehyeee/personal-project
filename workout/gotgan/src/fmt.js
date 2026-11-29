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
// 큰 숫자: 숫자는 크게, 단위(억·만·원)는 작게 — "3.91억" → 3.91<small>억</small>
export function bigWon(text) {
  const m = String(text).match(/^(.*?)([억만원]|개월치)$/);
  return m ? `${esc(m[1])}<small class="u">${m[2]}</small>` : esc(text);
}
