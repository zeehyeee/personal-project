// 판단에 쓰는 계산: 올해 목표 페이스, 장기 목표, 저축률, 비상금 몇 개월, 투자 점검, 월간 리포트 문장
import { monthFlow, allMonths, fromYm, ym, reasonOf, issueOf } from './flow.js';
import { won, pct } from './fmt.js';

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

// 장기 목표 (순자산 longGoal 을 longGoalDate 까지). 최근 12개월 순자산 증가 평균으로 잇는다
export function longPace(months, settings, k) {
  const goal = settings.longGoal;
  const end = atYm(settings.longGoalDate);
  if (!goal || end == null) return null;
  const flows = allMonths(months).filter((x) => x <= k).map((x) => monthFlow(months, x));
  const now = flows.at(-1);
  const recent = flows.slice(-12).filter((f) => f.netChange != null);
  const avg = recent.length ? recent.reduce((s, f) => s + f.netChange, 0) / recent.length : 0;
  const left = Math.max(0, goal - now.netWorth);
  const monthsLeft = Math.max(0, end - k);
  const out = { goal, end: fromYm(end), nw: now.netWorth, left, monthsLeft, avg, projected: now.netWorth + avg * monthsLeft, need: monthsLeft ? left / monthsLeft : null };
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
  return out;
}

export const savingsRate = (f, settings) => (settings.monthlyIncome && f.hasPrev ? f.saved / settings.monthlyIncome : null);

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
export function investCheck(model, k) {
  const { months, settings } = model;
  const f = monthFlow(months, k);
  const pool = f.accounts.filter((a) => ['stock', 'save', 'pension'].includes(a.cat));
  const total = pool.reduce((s, a) => s + a.bal, 0) || 1;
  const ratios = RATIO_CATS.map(([cat, name, key]) => {
    const bal = pool.filter((a) => a.cat === cat).reduce((s, a) => s + a.bal, 0);
    const share = (bal / total) * 100;
    const target = settings[key] ?? null;
    return { cat, name, bal, share, target, diff: target == null ? null : share - target };
  });
  const accounts = f.accounts.filter((a) => (a.cat === 'stock' || a.cat === 'pension') && a.principal > 0)
    .map((a) => ({ sub: a.sub, who: a.who, cat: a.cat, bal: a.bal, principal: a.principal, ret: (a.bal - a.principal) / a.principal }));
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

// AI와 상의할 때 붙여넣을 사실 요약
export function investSummary(model, k) {
  const c = investCheck(model, k);
  const em = emergency(c.f, model.settings);
  const pctTxt = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
  const lines = [
    `[바다네 곳간 투자 점검 · ${c.f.year}년 ${c.f.month}월 말 기준]`,
    `순자산 ${won(c.f.netWorth)} (가용자산 ${won(c.f.liquid.bal)} / 장기자산 ${won(c.f.locked.bal)})`,
    '',
    '자산 비율 (주식·현금·연금 안에서, 집 제외)',
    ...c.ratios.map((r) => `- ${r.name} ${won(r.bal)} · ${r.share.toFixed(1)}%${r.target != null ? ` (목표 ${r.target}%, ${r.diff >= 0 ? '+' : ''}${r.diff.toFixed(1)}%p)` : ''}`),
    '',
    '계좌별 수익률 (원금 대비)',
    ...(c.accounts.length ? c.accounts.map((a) => `- ${a.sub}${a.who !== 'with' ? `(${a.who})` : ''}: 원금 ${won(a.principal)} → ${won(a.bal)} (${pctTxt(a.ret)})`) : ['- 시트에 원금 기록이 없어요']),
    '',
    `투자로 불어난 돈 (넣은 돈 제외): ${c.gains.map((g) => `최근 ${g.n}개월 ${won(g.gain)}`).join(' · ')}`,
  ];
  if (em) lines.push(`비상금 ${won(em.bal)}${em.months != null ? ` · 필수 고정지출 ${won(em.fixed)} 기준 ${em.months.toFixed(1)}개월` : ''}`);
  if (c.signals.length) lines.push('', '앱이 본 신호', ...c.signals.map((s) => `- ${s.text}`));
  lines.push('', '이 상황에서 리밸런싱이나 수익 실현을 할지, 한다면 어디로 옮길지(예: S&P500 ETF) 같이 생각해 줘.');
  return lines.join('\n');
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

// 월간 리포트: 맨 위 문장 + 잘한 점 / 살펴볼 점 / 다음 달 제안
export function report(model, k) {
  const { months, memos, settings } = model;
  const f = monthFlow(months, k);
  const goal = settings.monthGoal;
  const ks = allMonths(months).filter((x) => x < k);
  const prevs = ks.slice(-3).map((x) => monthFlow(months, x)).filter((x) => x.hasPrev);
  const avg = prevs.length ? prevs.reduce((s, x) => s + x.saved, 0) / prevs.length : null;
  const met = goal ? f.goalDeposit >= goal : null;
  const streak = goalStreak(months, goal, k);
  const rate = savingsRate(f, settings);
  const good = [];
  const look = [];
  const next = [];

  let title;
  if (!f.hasPrev) title = `${f.month}월부터 곳간 기록을 시작했어요`;
  else if (met && !f.spent) title = `${f.month}월은 목표를 채우고 꺼내 쓴 돈 없이 ${won(f.saved)} 모았어요`;
  else if (met) title = `${f.month}월은 목표를 채웠고, 꺼내 쓴 돈을 빼면 ${won(f.saved)} 모았어요`;
  else if (goal) title = `${f.month}월은 월 목표까지 ${won(goal - f.goalDeposit)} 모자랐어요`;
  else title = `${f.month}월에 실제로 ${won(f.saved)} 모았어요`;

  if (met && streak >= 2) good.push({ emoji: '🌰', text: `${streak}개월 연속 월 목표를 채웠어요` });
  else if (met) good.push({ emoji: '🌰', text: `월 목표 ${won(goal)}를 채웠어요` });
  if (rate != null && rate >= 0.3) good.push({ emoji: '💪', text: `저축률 ${(rate * 100).toFixed(0)}% · 수입의 ${(rate * 100).toFixed(0)}%를 모았어요` });
  if (f.hasPrev && avg != null && f.saved > avg * 1.05) good.push({ emoji: '📈', text: `최근 ${prevs.length}개월 평균보다 ${won(f.saved - avg)} 더 모았어요` });
  if (f.hasPrev && f.gain > 0) good.push({ emoji: '🌱', text: `투자에서 ${won(f.gain)} 불었어요` });

  const outs = f.accounts.filter((a) => a.spent > 0).sort((x, y) => y.spent - x.spent);
  for (const a of outs.slice(0, 1)) {
    const r = reasonOf(memos, f, a) || issueOf(memos, f);
    look.push({ emoji: '💸', text: `${a.sub}에서 ${won(a.spent)} 꺼냈어요${r ? ` (${r})` : ''}`, needReason: !r });
  }
  const em = emergency(f, settings);
  if (em?.months != null && em.months < 3) look.push({ emoji: '🛟', text: `비상금은 필수 고정지출 ${em.months.toFixed(1)}개월치예요 (권장 3~6개월)` });
  else if (em?.goal && em.bal < em.goal && em.bal < em.prev) look.push({ emoji: '🛟', text: `비상금이 목표의 ${em.pct}%로 줄었어요` });
  if (goal && met === false) look.push({ emoji: '🎯', text: `정기 납입이 월 목표보다 ${won(goal - f.goalDeposit)} 적었어요` });
  if (f.hasPrev && f.gain < 0) look.push({ emoji: '🌧️', text: `투자 평가금이 ${won(-f.gain)} 줄었어요. 넣은 돈은 그대로예요` });

  const pace = yearPace(months, f.year, settings, k);
  if (pace?.goal) next.push({ emoji: '🗓️', text: paceText(pace) });
  const lp = longPace(months, settings, k);
  if (lp && !lp.done) next.push({ emoji: '🏔️', text: `${lp.end.year}년 ${won(lp.goal)}까지 ${won(lp.left)} · ${lp.reachAt ? `지금 페이스면 ${lp.reachAt.year}년 ${lp.reachAt.month}월` : '페이스를 올려야 해요'}` });
  if (em?.goal && em.bal < em.goal) {
    const per = em.regular || 100000;
    next.push({ emoji: '🛟', text: `비상금 목표까지 ${won(em.goal - em.bal)} · 월 ${won(per)}씩 ${Math.ceil((em.goal - em.bal) / per)}개월` });
  }
  const irp = limits(months, f.year, settings, k).find((l) => l.id === 'irp');
  if (irp && f.month >= 9 && irp.used < irp.limit) next.push({ emoji: '🧾', text: `IRP 세액공제 한도까지 ${won(irp.limit - irp.used)} 남았어요 (연말까지)` });

  return {
    f, title, avg, streak, met, rate,
    good: good.slice(0, 2), look: look.slice(0, 2), next: next.slice(0, 2),
    unreasoned: f.accounts.filter((a) => a.spent > 0 && !reasonOf(memos, f, a)).length,
  };
}
