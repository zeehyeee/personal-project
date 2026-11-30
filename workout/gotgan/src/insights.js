// 판단에 쓰는 계산: 올해 목표 페이스, 장기 목표, 저축률, 비상금 몇 개월, 투자 점검, 월간 리포트 문장
import { monthFlow, allMonths, fromYm, ym, reasonOf, issueOf } from './flow.js';
import { won, signed, pct } from './fmt.js';
import { accName } from './ui.js';

const atYm = (s) => { const [y, m] = String(s || '').split('-').map(Number); return y && m ? ym(y, m) : null; };

// 목표 연속 달성: k 부터 거꾸로. 입력 중인 달은 건너뛴다
export function goalStreak(months, goal, k) {
  if (!goal) return 0;
  let n = 0;
  let cur = k;
  let first = true;
  while (months.has(cur)) {
    const f = monthFlow(months, cur);
    if (first && f.missing.length) { cur -= 1; first = false; continue; }
    first = false;
    if (f.goalDeposit < goal) break;
    n += 1;
    cur -= 1;
  }
  return n;
}

// 올해 목표 페이스: 올해 모은 돈 = 올해 순자산이 늘어난 만큼 (달마다 grown 의 합)
// 남은 달은 성과급 같은 스팟 납입을 뺀 월평균으로 잇고, 아직 안 받은 성과급(bonusMonth)은 그 달에 더한다
export function yearPace(months, year, settings, upto = Infinity) {
  const flows = allMonths(months).filter((k) => fromYm(k).year === year && k <= upto).map((k) => monthFlow(months, k));
  if (!flows.length) return null;
  const goal = settings.yearGoal || null;
  let cum = 0;
  const series = flows.map((f) => ({ month: f.month, k: f.k, grown: f.grown, met: settings.monthGoal ? f.goalDeposit >= settings.monthGoal : null, partial: f.missing.length > 0, cum: (cum += f.grown) }));
  const saved = cum;
  const extra = flows.reduce((s, f) => s + (f.deposit - f.goalDeposit), 0); // 성과급 같은 스팟 납입
  const last = flows.at(-1).month;
  const avg = (saved - extra) / flows.length;
  const remaining = 12 - last;
  const bonus = settings.bonusYear && settings.bonusMonth > last ? settings.bonusYear : 0;
  const out = { year, saved, avg, last, remaining, bonus, series, projected: saved + avg * remaining + bonus, goal };
  if (!goal) return out;
  out.left = Math.max(0, goal - saved);
  out.ahead = saved - (goal * last) / 12; // 목표선(1월부터 같은 속도)보다 앞섰나
  if (saved >= goal) {
    out.reached = series.find((p) => p.cum >= goal).month;
  } else {
    let c = saved;
    for (let m = last + 1; m <= 12; m++) {
      c += avg + (settings.bonusMonth === m ? bonus : 0);
      if (c >= goal) { out.reach = m; break; }
    }
  }
  out.need = remaining > 0 ? Math.max(0, out.left - bonus) / remaining : null;
  return out;
}

export function paceText(p) {
  if (p.reached) return `올해 목표 ${won(p.goal)}를 ${p.reached}월에 넘었어요`;
  if (p.reach) return `지금 페이스면 ${p.reach}월에 목표를 넘어요`;
  if (!p.remaining) return `올해는 목표의 ${pct(p.saved, p.goal)}%를 모았어요`;
  if (p.need > Math.max(p.avg, 0) * 1.5) return `이 페이스면 연말에 ${won(p.projected)}, 목표의 ${pct(p.projected, p.goal)}%예요`;
  return `남은 ${p.remaining}달 동안 월 ${won(p.need)}씩이면 돼요`;
}

// 장기 목표 (순자산 longGoal 을 longGoalDate 까지)
// 페이스 = 최근 12개월 평균 저축(모은 돈 − 쓴 돈) + 앞으로 받을 성과급(bonusYear, 매년 bonusMonth, 실수령).
// 투자 수익은 페이스에 섞지 않고, 기한 안에 닿으려면 금융자산이 연 몇 % 불어나야 하는지(rate)로 따로 보여준다.
// 수익률은 투자 자산에만 붙는다: 주택 지불금·주택 원금 상환, 지금 있는 현금(비상금)은 0%
export function longPace(months, settings, k) {
  const goal = settings.longGoal;
  const end = atYm(settings.longGoalDate);
  if (!goal || end == null) return null;
  const flows = allMonths(months).filter((x) => x <= k).map((x) => monthFlow(months, x));
  const now = flows.at(-1);
  // 옮긴 돈(이동)은 모은 돈에 들어가지 않으니 퇴직금 전환 같은 한 번의 이동이 속도를 부풀리지 않는다
  const recent = flows.slice(-12);
  const avg = recent.length ? recent.reduce((s, f) => s + f.deposit - f.spent, 0) / recent.length : 0;
  const left = Math.max(0, goal - now.netWorth);
  const monthsLeft = Math.max(0, end - k);
  const sumCat = (cat) => now.accounts.filter((a) => a.cat === cat).reduce((s, a) => s + a.bal, 0);
  const houseNow = sumCat('house');
  const cashNow = sumCat('save');
  const houseAvg = recent.length ? recent.reduce((s, f) => s + f.accounts.filter((a) => a.cat === 'house').reduce((t, a) => t + a.dep, 0), 0) / recent.length : 0;
  const bonus = settings.bonusYear && settings.bonusMonth ? settings.bonusYear : 0;
  const isBonus = (x) => bonus && fromYm(x).month === settings.bonusMonth;
  // 달마다 순자산 경로 (r = 연 수익률). path[0] = 지금
  const path = (r, n, { inc = 0, bonusAmt = bonus } = {}) => {
    const m = (1 + r) ** (1 / 12) - 1;
    let inv = now.netWorth - houseNow - cashNow;
    let house = houseNow;
    const out = [now.netWorth];
    for (let i = 1; i <= n; i++) {
      inv = inv * (1 + m) + (avg - houseAvg) + inc + (isBonus(k + i) ? bonusAmt : 0);
      house += houseAvg;
      out.push(inv + house + cashNow);
    }
    return out;
  };
  const flat = path(0, Math.max(monthsLeft, 600));
  const bonusLeft = Array.from({ length: monthsLeft }, (_, i) => (isBonus(k + i + 1) ? bonus : 0)).reduce((a, b) => a + b, 0);
  const firstAt = (amount) => { const i = flat.findIndex((v) => v >= amount); return i < 0 ? null : fromYm(k + i); };
  const out = {
    goal, endK: end, end: fromYm(end), nw: now.netWorth, left, monthsLeft, avg, bonus, bonusLeft,
    projected: flat[monthsLeft], pacePath: flat.slice(0, monthsLeft + 1),
    need: monthsLeft ? Math.max(0, left - bonusLeft) / monthsLeft : null,
    fin: now.netWorth - houseNow, houseAvg,
  };
  // 만약에 계산기: 월 저축을 inc 더하고, 연 수익률 r, 성과급 중 bonusAmt 를 저축하면
  out.project = ({ inc = 0, r = 0, bonusAmt = bonus } = {}, n = monthsLeft + 240) => path(r, n, { inc, bonusAmt });
  out.k = k;
  if (!left || !monthsLeft || flat[monthsLeft] >= goal) out.rate = flat[monthsLeft] >= goal ? 0 : null;
  else {
    let lo = 0;
    let hi = 0.8;
    if (path(hi, monthsLeft)[monthsLeft] < goal) out.rate = null;
    else {
      for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (path(mid, monthsLeft)[monthsLeft] < goal) lo = mid; else hi = mid; }
      out.rate = hi;
    }
  }
  if (!left) out.done = true;
  else out.reachAt = firstAt(goal);
  // 1억 단위 이정표: 지난 것(넘은 달)과 다음 것
  const step = 1e8;
  out.milestones = [];
  for (let m = Math.floor((flows[0]?.netWorth || 0) / step) + 1; m * step <= now.netWorth; m++) {
    const hit = flows.find((f) => f.netWorth >= m * step);
    out.milestones.push({ amount: m * step, at: hit ? { year: hit.year, month: hit.month } : null });
  }
  out.next = Math.min(goal, (Math.floor(now.netWorth / step) + 1) * step);
  out.ahead = [];
  for (let m = Math.floor(now.netWorth / step) + 1; m * step <= goal; m++) {
    const amount = m * step;
    out.ahead.push({ amount, left: amount - now.netWorth, at: firstAt(amount) });
  }
  return out;
}

// 지금 금액 nw + 매달 저축 avg 로 n 달 뒤 goal 에 닿으려면 필요한 연 수익률 (저축만으로 되면 0, 못 구하면 null)
export function requiredRate(nw, avg, n, goal) {
  const fv = (m) => (m ? nw * (1 + m) ** n + (avg * ((1 + m) ** n - 1)) / m : nw + avg * n);
  if (!n || fv(0) >= goal) return 0;
  let lo = 0;
  let hi = 0.05; // 월 5% (연 80% 가까이)까지만 찾는다
  if (fv(hi) < goal) return null;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (fv(mid) < goal) lo = mid; else hi = mid; }
  return (1 + hi) ** 12 - 1;
}

export const savingsRate = (f, settings) => (settings.monthlyIncome && f.hasPrev ? f.grown / settings.monthlyIncome : null);

// 비상금: 세부 이름에 '비상금'이 들어간 통장. 필수 고정지출로 몇 개월 버티나
export function emergency(f, settings) {
  const accs = f.accounts.filter((a) => a.cat === 'save' && a.sub.includes('비상금'));
  if (!accs.length) return null;
  const bal = accs.reduce((s, a) => s + a.bal, 0);
  const prev = accs.reduce((s, a) => s + (a.prevBal ?? a.bal), 0);
  const goal = settings.emergencyGoal || null;
  const fixed = settings.monthlyFixed || null;
  return { bal, prev, goal, pct: goal ? pct(bal, goal) : null, months: fixed ? bal / fixed : null, fixed, regular: accs.reduce((s, a) => s + a.depRegular, 0) };
}

// 올해 ISA·IRP 넣은 돈 vs 한도
export function limits(months, year, settings, upto = Infinity) {
  const ks = allMonths(months).filter((k) => fromYm(k).year === year && k <= upto);
  const dep = (re) => ks.reduce((s, k) => s + [...months.get(k).values()].filter((a) => re.test(a.sub)).reduce((t, a) => t + a.dep, 0), 0);
  const out = [];
  if (settings.isaLimitYear) out.push({ id: 'isa', name: 'ISA 연 납입 한도', used: dep(/ISA/i), limit: settings.isaLimitYear });
  if (settings.irpTaxLimit) out.push({ id: 'irp', name: 'IRP 세액공제 한도', used: dep(/IRP/i), limit: settings.irpTaxLimit });
  return out;
}

export function depositRun(months, key, k) {
  let n = 0;
  while (months.get(k - n)?.get(key)?.dep > 0) n += 1;
  return n;
}

// 투자 점검: 비율 vs 목표 비율, 수익률, 기간별 투자 손익, 검토 신호. 판단은 사람이 하고 앱은 사실과 신호만
const RATIO_CATS = [['stock', '주식', 'targetStockRatio'], ['save', '현금', 'targetSaveRatio'], ['pension', '연금', 'targetPensionRatio']];
// 비율·수익률에서는 ISA 를 주식으로 본다 (시트 항목은 '연금'이어도. 사용자 결정)
export const ratioCat = (a) => (/ISA/i.test(a.sub) ? 'stock' : a.cat);
export function investCheck(model, k) {
  const { months, settings } = model;
  const f = monthFlow(months, k);
  const pool = f.accounts.filter((a) => ['stock', 'save', 'pension'].includes(a.cat));
  const total = pool.reduce((s, a) => s + a.bal, 0) || 1;
  const ratios = RATIO_CATS.map(([cat, name, key]) => {
    const bal = pool.filter((a) => ratioCat(a) === cat).reduce((s, a) => s + a.bal, 0);
    const share = (bal / total) * 100;
    const target = settings[key] ?? null;
    return { cat, name, bal, share, target, diff: target == null ? null : share - target };
  });
  const accounts = f.accounts.filter((a) => (a.cat === 'stock' || a.cat === 'pension') && a.principal > 0)
    .map((a) => ({ sub: a.sub, who: a.who, cat: ratioCat(a), bal: a.bal, principal: a.principal, ret: (a.bal - a.principal) / a.principal, dep: a.depRegular }));
  const stockAcc = accounts.filter((a) => a.cat === 'stock');
  const stockPrincipal = stockAcc.reduce((s, a) => s + a.principal, 0);
  const stockRet = stockPrincipal ? (stockAcc.reduce((s, a) => s + a.bal, 0) - stockPrincipal) / stockPrincipal : null;
  const ks = allMonths(months).filter((x) => x <= k);
  const gainOver = (n) => ks.slice(-n).reduce((s, x) => s + monthFlow(months, x).gain, 0);
  const gains = [3, 6, 12].map((n) => ({ n, gain: gainOver(n) }));
  const signals = [];
  const stock = ratios[0];
  if (stock.diff != null && stock.diff >= 5 && stockRet != null && stockRet >= 0.15) {
    signals.push({ emoji: '🔔', text: `주식 비중이 목표보다 ${stock.diff.toFixed(0)}%p 높고 수익률이 +${(stockRet * 100).toFixed(0)}%예요. 일부 수익 실현이나 리밸런싱을 검토해 볼 만한 구간이에요` });
  } else if (stock.diff != null && Math.abs(stock.diff) >= 5) {
    signals.push({ emoji: '⚖️', text: `주식 비중이 목표보다 ${Math.abs(stock.diff).toFixed(0)}%p ${stock.diff > 0 ? '높아요' : '낮아요'}` });
  }
  const cash = ratios[1];
  if (cash.diff != null && cash.diff <= -5) signals.push({ emoji: '🛟', text: `현금 비중이 목표보다 ${Math.abs(cash.diff).toFixed(0)}%p 낮아요` });
  return { f, ratios, accounts, stockRet, gains, signals, hasTargets: ratios.some((r) => r.target != null) };
}

export function records(months, goal) {
  const flows = allMonths(months).map((k) => monthFlow(months, k)).filter((f) => f.hasPrev);
  const best = flows.reduce((b, f) => (!b || f.saved > b.saved ? f : b), null);
  const all = allMonths(months).map((k) => monthFlow(months, k));
  const high = all.reduce((b, f) => (!b || f.netWorth > b.netWorth ? f : b), null);
  let longest = 0;
  let run = 0;
  let prevK = null;
  if (goal) for (const k of allMonths(months)) {
    const f = monthFlow(months, k);
    const ok = !f.missing.length && f.goalDeposit >= goal;
    run = ok ? (prevK === k - 1 && run ? run + 1 : 1) : 0;
    longest = Math.max(longest, run);
    prevK = k;
  }
  return { best, high, longest };
}

// 지금 손볼 것: 해당될 때만. { emoji, text, sub, action? }
export function todos(model, k) {
  const { months, memos = {}, settings } = model;
  const f = monthFlow(months, k);
  const out = [];
  if (f.missing.length) out.push({ emoji: '✍️', text: `${f.month}월 ${f.missing.length}개 계좌가 아직 입력 전이에요`, sub: f.missing.map((m) => m.sub).slice(0, 3).join(', ') });
  const em = emergency(f, settings);
  if (em?.months != null && em.months < 3) {
    out.push({ emoji: '🛟', text: `비상금이 필수 고정지출 ${em.months.toFixed(1)}개월치예요`, sub: `권장 3개월까지 ${won(em.fixed * 3 - em.bal)} 더` });
  } else if (em?.goal && em.bal < em.goal) {
    out.push({ emoji: '🛟', text: `비상금이 목표의 ${em.pct}%예요`, sub: `목표 ${won(em.goal)}까지 ${won(em.goal - em.bal)}` });
  }
  for (const sg of investCheck(model, k).signals) out.push({ emoji: sg.emoji, text: sg.text, sub: '투자 비율 아래에서 자세히' });
  const pace = yearPace(months, f.year, settings, k);
  if (pace?.goal && !pace.reached && pace.projected < pace.goal) {
    out.push({ emoji: '🗓️', text: `이 페이스면 올해 목표보다 ${won(pace.goal - pace.projected)} 모자라요`, sub: pace.remaining ? `남은 ${pace.remaining}달 월 ${won(pace.need)}씩이면 채워요` : '' });
  }
  const irp = limits(months, f.year, settings, k).find((l) => l.id === 'irp');
  if (irp && f.month >= 9 && irp.used < irp.limit) out.push({ emoji: '🧾', text: `IRP 세액공제 한도까지 ${won(irp.limit - irp.used)} 남았어요`, sub: '12월 31일까지 넣은 만큼 공제돼요' });
  const blank = f.accounts.filter((a) => a.spent > 0 && !reasonOf(memos, f, a));
  if (blank.length) out.push({ emoji: '✏️', text: `${f.month}월 쓴 돈 ${blank.length}건의 사유가 비어 있어요`, sub: blank.map((a) => `${a.sub} ${won(a.spent)}`).join(', '), action: 'open-month' });
  return out;
}

// AI와 상의할 때 붙여넣을 전체 요약 (사실만, 판단은 AI와 사람이)
// 중심은 '올해 총 모은 돈 목표를 어떻게 채울까'. 남은 달이 많으면 올해 채우기, 연말(남은 달 ≤ 1)이면 올해 마무리 + 내년 계획
// 원칙: 숫자의 범위를 밝힌다(금융자산 vs 주택), 업데이트 안 하는 평가액은 표시, 질문에 특정 상품을 넣지 않는다
export function fullSummary(model, k) {
  const { months, settings, loanRates = [], memos = {} } = model;
  const f = monthFlow(months, k);
  const c = investCheck(model, k);
  const em = emergency(f, settings);
  const lp = longPace(months, settings, k);
  const pctTxt = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
  const stale = settings.noUpdateWho || [];
  const nameOf = (a) => `${accName(a)}${a.who && a.who !== 'with' ? ` · ${a.who}` : ' · 함께'}`;
  const house = f.accounts.filter((a) => a.cat === 'house').reduce((s, a) => s + a.bal, 0);
  const houseDep = f.accounts.filter((a) => a.cat === 'house').reduce((s, a) => s + a.depRegular, 0);
  const yf = allMonths(months).filter((x) => fromYm(x).year === f.year && x <= k).map((x) => monthFlow(months, x));
  const ys = (g) => yf.reduce((s, x) => s + g(x), 0);
  const grown = ys((x) => x.grown);
  const goal = settings.yearGoal;
  const mGoal = settings.monthGoal;
  const remaining = 12 - f.month;
  const L = [`[바다네 곳간 · ${f.year}년 ${f.month}월 말 기준 · 숫자는 시트 기록]`, ''];

  // ① 올해 목표 (메인)
  L.push(`■ 올해 목표: 총 모은 돈 ${goal ? won(goal) : '(목표 없음)'}${mGoal ? ` · 월 ${won(mGoal)}` : ''}`);
  L.push(`- 지금 ${signed(grown)}${goal ? ` (${pct(grown, goal)}%) · 남은 ${won(Math.max(0, goal - grown))} · 남은 ${remaining}달` : ''}`);
  if (goal && remaining >= 2 && grown < goal) {
    const bonusAhead = settings.bonusYear && settings.bonusMonth > f.month ? settings.bonusYear : 0;
    L.push(`- 목표까지 남은 달 월 ${won(Math.max(0, goal - grown - bonusAhead) / remaining)}씩 필요${bonusAhead ? ` (남은 성과급 ${won(bonusAhead)} 반영)` : ''}`);
  }
  L.push(`- 올해 합계: 모은 돈 ${won(ys((x) => x.deposit))} − 쓴 돈 ${won(ys((x) => x.spent))} + 투자 수익 ${signed(ys((x) => x.profit))} = 총 모은 돈 ${signed(grown)}`);
  L.push(`- 달마다 총 모은 돈${mGoal ? ` (✓ = 월 목표 넘음, ${yf.filter((x) => x.grown >= mGoal).length}/${yf.length}달)` : ''}:`);
  L.push(yf.map((x) => `${x.month}월 ${signed(x.grown)}${mGoal && x.grown >= mGoal ? ' ✓' : ''}`).join(' · '));
  L.push(`- 달마다 모은 돈 / 쓴 돈 / 투자 수익: ${yf.map((x) => `${x.month}월 ${won(x.deposit)}/${x.spent ? won(x.spent) : '0'}/${Math.abs(x.profit) >= 1e4 ? signed(x.profit) : '0'}`).join(' · ')}`);
  const outs = yf.flatMap((x) => x.accounts.filter((a) => a.spent > 0).map((a) => ({ x, a })));
  if (outs.length) L.push(`- 올해 쓴 돈 내역: ${outs.map(({ x, a }) => `${x.month}월 ${accName(a)} ${won(a.spent)}${reasonOf(memos, x, a) ? `(${reasonOf(memos, x, a)})` : ''}`).join(' · ')}`);

  // ② 장기 목표
  if (lp) {
    L.push('', `■ 장기 목표: ${lp.end.year}년 ${lp.end.month}월까지 순자산 ${won(lp.goal)} (지금 ${won(lp.nw)}, 남은 ${won(lp.left)}, ${lp.monthsLeft}개월)`);
    L.push(`- 최근 1년 월평균 저축(모은 돈 − 쓴 돈) ${won(lp.avg)} (주택 원금 ${won(lp.houseAvg)} 포함)${lp.bonus ? ` + 성과급 매년 ${won(lp.bonus)}(실수령)` : ''}`);
    L.push(`- ${lp.bonus ? '저축·성과급만으로' : '저축만으로'} ${lp.end.year}년 ${lp.end.month}월 ${won(lp.projected)}${lp.rate ? ` · 기한 안에 닿으려면 투자 자산이 연 ${(lp.rate * 100).toFixed(1)}%씩 불어나야 함 (주택·현금은 0%)` : ''}`);
  }

  // ③ 순자산과 돈 흐름
  L.push('', '■ 순자산', `- ${won(f.netWorth)} = 금융자산 ${won(f.netWorth - house)} + 주택 지불금 ${won(house)} (집 시세 미반영, 대출은 빼지 않음)`);
  if (f.loanBal != null) {
    const rate = (loanRates.find((r) => !r.end) || loanRates.at(-1))?.rate;
    L.push(`- 남은 대출 ${won(f.loanBal)}${rate != null ? ` · 금리 ${rate}%` : ''}${settings.monthlyTotal ? ` · 월 원리금 ${won(settings.monthlyTotal)}` : ''}${settings.monthlyPrincipal ? `(원금 ${won(settings.monthlyPrincipal)})` : ''}`);
  }
  L.push('', '■ 한 달 돈 흐름');
  if (settings.monthlyIncome || settings.monthlyFixed) L.push(`- 수입 ${settings.monthlyIncome ? won(settings.monthlyIncome) : '—'} · 필수 고정지출 ${settings.monthlyFixed ? won(settings.monthlyFixed) : '—'} (대출 원리금 포함)`);
  const regular = f.accounts.filter((a) => a.depRegular > 0).sort((a, b) => b.depRegular - a.depRegular);
  if (regular.length) L.push(`- ${f.month}월 정기 납입 ${won(regular.reduce((s, a) => s + a.depRegular, 0))}: ${regular.map((a) => `${nameOf(a)} ${won(a.depRegular)}`).join(', ')}`);
  if (houseDep) L.push(`- 이 중 주택 지불금 ${won(houseDep)}은 대출 원리금의 원금이라 필수 고정지출에도 들어 있음 (두 번 빼지 않기)`);
  for (const a of f.side) L.push(`- 따로 보는 통장(순자산 미포함): ${accName(a)} ${won(a.bal)}`);

  // ④ 투자
  L.push('', '■ 자산 비율 (금융자산 안에서, ISA는 주식으로)', ...c.ratios.map((r) => `- ${r.name} ${won(r.bal)} · ${r.share.toFixed(1)}%${r.target != null ? ` (목표 ${r.target}%, ${r.diff >= 0 ? '+' : ''}${r.diff.toFixed(1)}%p)` : ''}`));
  if (c.accounts.length) {
    L.push('', '■ 계좌별 (평가액 / 원금 / 수익률)');
    for (const a of c.accounts) L.push(`- ${nameOf(a)}: ${won(a.bal)} / ${won(a.principal)} / ${stale.includes(a.who) ? '평가액 업데이트 안 함' : pctTxt(a.ret)}`);
    if (c.accounts.some((a) => stale.includes(a.who))) L.push(`- ${stale.join(', ')} 계좌는 평가액을 업데이트하지 않아요. 수익률 0%·평가 변화는 실제 성과가 아니에요`);
  }

  // ⑤ 안전망 · 계획 · 메모
  L.push('', '■ 안전망');
  if (em) L.push(`- 비상금 ${won(em.bal)}${em.months != null ? ` = 필수 고정지출 ${em.months.toFixed(1)}개월치` : ''}${em.goal ? ` (목표 ${won(em.goal)})` : ''}`);
  for (const l of limits(months, f.year, settings, k)) L.push(`- ${l.name}: 올해 ${won(l.used)} / ${won(l.limit)}${l.id === 'irp' ? ' (12월 31일까지)' : ''}`);
  if (settings.bonusYear && settings.bonusMonth) L.push('', '■ 계획', `- 성과급 매년 ${settings.bonusMonth}월 ${won(settings.bonusYear)} (실수령)`);
  if (settings.aiNote) L.push('', '■ 메모', settings.aiNote);

  // ⑥ 질문: 총 모은 돈을 늘리는 계획과 동기부여
  L.push('');
  if (remaining >= 2) {
    L.push(`질문: 올해 총 모은 돈 목표를 남은 ${remaining}달 동안 최대한 채우는 계획을 같이 세워 줘.`,
      '1. 모은 돈 늘리기 · 쓴 돈 줄이기 · 투자 수익 관리 중 어디서 얼마를 만들 수 있을지 (달마다 금액으로)',
      '2. 월 목표를 넘긴 달과 못 넘긴 달은 무엇이 달랐는지, 잘한 점과 바꿀 점',
      `3. 이 페이스면 장기 목표${lp ? `(${lp.end.year}년 ${won(lp.goal)})` : ''}는 어떻게 되는지`);
  } else {
    L.push('질문: 올해를 마무리하고 내년 총 모은 돈 계획을 같이 세워 줘.',
      `1. ${remaining ? '남은 한 달' : '올해'} 총 모은 돈을 조금이라도 늘릴 방법`,
      '2. 올해 잘한 점과 바꿀 점 (월 목표를 넘긴 달과 못 넘긴 달의 차이로)',
      '3. 내년 연 목표 · 월 목표와, 달마다 모은 돈 · 쓴 돈 · 투자 수익을 어떻게 챙기면 총 모은 돈이 늘지');
  }
  L.push('비상금은 따로 계획이 있으니, 총 모은 돈을 늘리는 쪽에 집중해서 답해 줘.');
  return L.join('\n');
}
