// 자산: 지금 얼마 있나. 쓸 수 있는 돈 / 묶인 돈, 계좌별 잔액, 추이, 대출
import { monthFlow, allMonths, CAT_COLOR, CAT_NAME, ym } from '../flow.js';
import { won, signed, pct, esc } from '../fmt.js';
import { worthTrend } from '../chart.js';
import { monthNav } from './home.js';

const ORDER = ['save', 'stock', 'pension', 'house'];

function rateAt(rates, k) {
  const at = (s) => { const [y, m] = String(s).split('-').map(Number); return y && m ? ym(y, m) : null; };
  return rates.find((r) => at(r.start) != null && at(r.start) <= k && (!r.end || at(r.end) >= k))?.rate ?? null;
}

export function renderAssets(state) {
  const { months, settings, loanRates } = state.model;
  const f = monthFlow(months, state.k);
  const assets = f.accounts.filter((a) => a.cat !== 'loan');
  const flows = allMonths(months).filter((k) => k <= state.k).map((k) => monthFlow(months, k));
  const byCat = ORDER.map((c) => ({ c, bal: assets.filter((a) => a.cat === c).reduce((s, a) => s + a.bal, 0) })).filter((x) => x.bal);
  const total = f.netWorth || 1;

  const group = (g, title) => {
    const list = assets.filter((a) => a.group === g).sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat) || b.bal - a.bal);
    if (!list.length) return '';
    return `<p class="grp-title">${title} · ${won(list.reduce((s, a) => s + a.bal, 0))}</p><ul class="rows">${list.map((a) => {
      const ret = a.principal > 0 && (a.cat === 'stock' || a.cat === 'pension') ? (a.bal - a.principal) / a.principal : null;
      return `<li><span class="dot" style="background:${CAT_COLOR[a.cat]}"></span>
        <span class="name">${esc(a.sub)}${a.who !== 'with' ? `<span class="who">${esc(a.who)}</span>` : ''}<small>${CAT_NAME[a.cat]}${ret != null ? ` · 수익률 <span class="${ret >= 0 ? 'up' : 'down'}">${ret >= 0 ? '+' : ''}${(ret * 100).toFixed(1)}%</span>` : ''}</small></span>
        <span class="amt num">${won(a.bal)}${a.delta != null && a.delta !== 0 ? `<small class="${a.delta > 0 ? 'up' : 'down'}">${signed(a.delta)}</small>` : ''}</span></li>`;
    }).join('')}</ul>`;
  };

  let loan = '';
  if (f.loanBal != null) {
    const totalLoan = settings.totalLoan || null;
    const paid = totalLoan ? totalLoan - f.loanBal : null;
    const rate = rateAt(loanRates, state.k);
    let left = '';
    if (settings.loanEnd) {
      const [ey, em] = settings.loanEnd.split('-').map(Number);
      const n = ym(ey, em) - state.k;
      if (n > 0) left = `${Math.floor(n / 12)}년 ${n % 12}개월 남음`;
    }
    loan = `<section class="card"><div class="sec-title"><h2>대출</h2><span>${esc(settings.bank || '')}${rate ? ` · 금리 ${rate}%` : ''}</span></div>
      <div class="compare"><div><span>남은 대출</span><b class="num">${won(f.loanBal)}</b></div><div><span>이번 달 상환</span><b class="num">${f.loanRepaid ? won(f.loanRepaid) : '—'}</b></div></div>
      ${totalLoan ? `<div class="goal"><div class="goal-row"><span>갚은 돈 ${won(paid)} / ${won(totalLoan)}</span><b>${(paid / totalLoan * 100).toFixed(1)}%</b></div>
        <div class="bar" style="background:var(--s1)"><i style="width:${Math.max(0.5, pct(paid, totalLoan))}%;background:var(--c-house)"></i></div></div>` : ''}
      ${left ? `<p class="lead" style="margin:10px 0 0">${left}</p>` : ''}</section>`;
  }

  return `${monthNav(state)}
    <section class="hero blue">
      <div class="mascot"><span class="bubble">${f.netChange > 0 ? '수면 위로<br>쑥쑥 올라와요 🌊' : f.netChange < 0 ? '잠깐 잠수 중<br>곧 올라와요' : '곳간 지키는 중'}</span><span class="pet">🐳</span></div>
      <div class="hero-label">${f.month}월 기준 모은 돈 전체</div>
      <div class="hero-amt num">${won(f.netWorth)}</div>
      <div class="hero-sub">${f.netChange != null ? `지난달보다 <b class="num ${f.netChange >= 0 ? 'up' : 'down'}">${signed(f.netChange)}</b>` : '기록 첫 달'}</div>
      <div class="hero-stats" style="grid-template-columns:1fr 1fr">
        <div><span>쓸 수 있는 돈 · 현금·주식</span><b class="num">${won(f.liquid.bal)}</b></div>
        <div><span>묶인 돈 · 연금·주택</span><b class="num">${won(f.locked.bal)}</b></div>
      </div>
    </section>
    <section class="card"><h2>어디에 있나</h2>
      <div class="stack">${byCat.map((x) => `<i style="flex:${x.bal};background:${CAT_COLOR[x.c]}"></i>`).join('')}</div>
      <div class="legend">${byCat.map((x) => `<span>${CAT_NAME[x.c]} ${pct(x.bal, total)}%</span>`).join('')}</div>
      <div style="margin-top:16px">${group('liquid', '쓸 수 있는 돈')}${group('locked', '묶인 돈')}</div>
    </section>
    ${flows.length > 1 ? `<section class="card"><div class="sec-title"><h2>모은 돈 추이</h2><span>최근 ${Math.min(12, flows.length)}개월</span></div>${worthTrend(flows)}
      <div class="legend" style="justify-content:flex-start;gap:12px;margin-top:6px"><span><i class="dot" style="display:inline-block;background:var(--c-save)"></i> 쓸 수 있는 돈</span><span><i class="dot" style="display:inline-block;background:var(--c-house);opacity:.55"></i> 묶인 돈</span></div></section>` : ''}
    ${loan}`;
}
