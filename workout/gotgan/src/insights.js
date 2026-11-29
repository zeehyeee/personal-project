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
// 페이스 = 최근 12개월 평균 저축(모은 돈 − 쓴 돈). 투자 수익은 해마다 크게 흔들려서 페이스에 섞지 않고,
// 목표에 닿으려면 금융자산이 연 몇 % 불어나야 하는지(rate)로 따로 보여준다.
// 수익률은 금융자산(주택 지불금 뺀 것)과 그 저축에만 붙는다: 주택 지불금·주택 원금 상환은 수익이 없다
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
  const out = { goal, endK: end, end: fromYm(end), nw: now.netWorth, left, monthsLeft, avg, projected: now.netWorth + avg * monthsLeft, need: monthsLeft ? left / monthsLeft : null };
  const houseNow = now.accounts.filter((a) => a.cat === 'house').reduce((s, a) => s + a.bal, 0);
  const houseAvg = recent.length ? recent.reduce((s, f) => s + f.accounts.filter((a) => a.cat === 'house').reduce((t, a) => t + a.dep, 0), 0) / recent.length : 0;
  out.fin = now.netWorth - houseNow;
  out.houseAvg = houseAvg;
  out.rate = requiredRate(out.fin, avg - houseAvg, monthsLeft, goal - houseNow - houseAvg * monthsLeft);
  if (!left) out.done = true;
  else if (avg > 0) out.reachAt = fromYm(k + Math.ceil(left / avg));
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
    out.ahead.push({ amount, left: amount - now.netWorth, at: avg > 0 ? fromYm(k + Math.ceil((amount - now.netWorth) / avg)) : null });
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
// 원칙: 숫자의 범위를 밝힌다(금융자산 vs 주택), 업데이트 안 하는 평가액은 표시, 질문에 특정 상품을 넣지 않는다
export function fullSummary(model, k) {
  const { months, settings, loanRates = [] } = model;
  const f = monthFlow(months, k);
  const c = investCheck(model, k);
  const em = emergency(f, settings);
  const lp = longPace(months, settings, k);
  const pctTxt = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
  const stale = settings.noUpdateWho || [];
  const nameOf = (a) => `${accName(a)}${a.who && a.who !== 'with' ? ` · ${a.who}` : ' · 함께'}`;
  const house = f.accounts.filter((a) => a.cat === 'house').reduce((s, a) => s + a.bal, 0);
  const next = fromYm(k + 1);
  const L = [`[바다네 곳간 · ${f.year}년 ${f.month}월 말 기준 · 숫자는 시트 기록]`, ''];

  L.push('■ 순자산', `- ${won(f.netWorth)} = 금융자산 ${won(f.netWorth - house)} + 주택 지불금 ${won(house)} (집 시세 미반영, 대출은 빼지 않음)`);
  if (f.loanBal != null) {
    const rate = (loanRates.find((r) => !r.end) || loanRates.at(-1))?.rate;
    L.push(`- 남은 대출 ${won(f.loanBal)}${rate != null ? ` · 금리 ${rate}%` : ''}${settings.monthlyTotal ? ` · 월 원리금 ${won(settings.monthlyTotal)}` : ''}${settings.monthlyPrincipal ? `(원금 ${won(settings.monthlyPrincipal)})` : ''}`);
  }

  L.push('', '■ 한 달 돈 흐름');
  if (settings.monthlyIncome || settings.monthlyFixed) L.push(`- 수입 ${settings.monthlyIncome ? won(settings.monthlyIncome) : '—'} · 필수 고정지출 ${settings.monthlyFixed ? won(settings.monthlyFixed) : '—'} (대출 상환 포함)`);
  const regular = f.accounts.filter((a) => a.depRegular > 0).sort((a, b) => b.depRegular - a.depRegular);
  if (regular.length) L.push(`- ${f.month}월 정기 납입 ${won(regular.reduce((s, a) => s + a.depRegular, 0))}: ${regular.map((a) => `${nameOf(a)} ${won(a.depRegular)}`).join(', ')}`);
  for (const a of f.side) L.push(`- 따로 보는 통장(순자산 미포함): ${accName(a)} ${won(a.bal)}`);

  const yf = allMonths(months).filter((x) => fromYm(x).year === f.year && x <= k).map((x) => monthFlow(months, x));
  const ys = (g) => yf.reduce((s, x) => s + g(x), 0);
  const grown = ys((x) => x.grown);
  L.push('', `■ 올해 (${yf[0]?.month ?? 1}~${f.month}월)`, `- 모은 돈 ${won(ys((x) => x.deposit))} · 쓴 돈 ${won(ys((x) => x.spent))} · 투자 수익 ${signed(ys((x) => x.profit))} → 총 모은 돈 ${signed(grown)}${settings.yearGoal ? ` (연 목표 ${won(settings.yearGoal)}의 ${pct(grown, settings.yearGoal)}%)` : ''}`);
  L.push(`- ${f.month}월: 모은 돈 ${won(f.deposit)} · 쓴 돈 ${won(f.spent)} · 투자 수익 ${signed(f.profit)} → 총 모은 돈 ${signed(f.grown)}`);

  if (lp) {
    L.push('', `■ 장기 목표: ${lp.end.year}년 ${lp.end.month}월까지 순자산 ${won(lp.goal)} (남은 ${won(lp.left)}, ${lp.monthsLeft}개월)`);
    L.push(`- 최근 1년 월평균 저축(모은 돈 − 쓴 돈) ${won(lp.avg)}, 이 중 주택 원금 ${won(lp.houseAvg)}`);
    L.push(`- 저축만으로 ${lp.end.year}년 ${lp.end.month}월 ${won(lp.projected)}${lp.rate ? ` · 기한 안에 닿으려면 금융자산이 연 ${(lp.rate * 100).toFixed(1)}%씩 불어나야 함` : ''}`);
  }

  L.push('', '■ 자산 비율 (금융자산 안에서, ISA는 주식으로)', ...c.ratios.map((r) => `- ${r.name} ${won(r.bal)} · ${r.share.toFixed(1)}%${r.target != null ? ` (목표 ${r.target}%, ${r.diff >= 0 ? '+' : ''}${r.diff.toFixed(1)}%p)` : ''}`));
  if (c.accounts.length) {
    L.push('', '■ 계좌별 (평가액 / 원금 / 수익률)');
    for (const a of c.accounts) {
      const noUpd = stale.includes(a.who);
      L.push(`- ${nameOf(a)}: ${won(a.bal)} / ${won(a.principal)} / ${noUpd ? '평가액 업데이트 안 함' : pctTxt(a.ret)}`);
    }
    if (c.accounts.some((a) => stale.includes(a.who))) L.push(`- ${stale.join(', ')} 계좌는 평가액을 업데이트하지 않아요. 수익률 0%·평가 변화는 실제 성과가 아니에요`);
  }

  L.push('', '■ 안전망');
  if (em) L.push(`- 비상금 ${won(em.bal)}${em.months != null ? ` = 필수 고정지출 ${em.months.toFixed(1)}개월치` : ''}${em.goal ? ` (목표 ${won(em.goal)})` : ''}`);
  for (const l of limits(months, f.year, settings, k)) L.push(`- ${l.name}: 올해 ${won(l.used)} / ${won(l.limit)}${l.id === 'irp' ? ' (12월 31일까지)' : ''}`);
  if (settings.bonusYear && settings.bonusMonth) L.push('', '■ 계획', `- 성과급 매년 ${settings.bonusMonth}월 ${won(settings.bonusYear)}`);
  if (settings.aiNote) L.push('', '■ 메모', settings.aiNote);

  L.push('', `질문: ${next.month}월에 남는 돈과 지금 자산을 어떻게 두면 좋을지 우선순위와 금액으로 같이 생각해 줘.`,
    '1. 비상금 · 연금 세액공제 · 투자 중 어디에 얼마씩',
    '2. 자산 비율이 목표와 다른 부분을 조정할지, 한다면 무엇을 어디로',
    `3. 장기 목표${lp ? `(${lp.end.year}년 ${won(lp.goal)})` : ''}에 맞추려면 저축 · 기한 · 투자 중 무엇을 바꿔야 할지`);
  return L.join('\n');
}
