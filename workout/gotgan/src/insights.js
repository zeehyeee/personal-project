// "더 모으고 싶게" 만드는 계산: 목표 달성·연속, 올해 페이스, 비상금·한도, 월간 리포트 문장
import { monthFlow, allMonths, fromYm, reasonOf, issueOf } from './flow.js';
import { won, pct } from './fmt.js';

// 한 달의 상태 (달력 칸 표시)
export function monthStatus(f, goal) {
  if (!f || !f.accounts.length) return { kind: 'none' };
  const unplanned = f.spent - f.spentPlanned;
  return {
    kind: f.missing.length ? 'partial' : 'done',
    met: goal ? f.goalDeposit >= goal : null,
    out: !f.hasPrev ? null : unplanned > 0 ? 'out' : f.spentPlanned > 0 ? 'plan' : null,
  };
}

// 목표 연속 달성: k 부터 거꾸로. 입력 중인 달은 건너뛰고 세지 않는다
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

export function metCount(months, goal, year) {
  if (!goal) return 0;
  return allMonths(months).filter((k) => fromYm(k).year === year).map((k) => monthFlow(months, k))
    .filter((f) => !f.missing.length && f.goalDeposit >= goal).length;
}

// 올해 페이스 (실제 모은 돈 기준). upto 달까지 본다
export function yearPace(months, year, goal, upto = Infinity) {
  const flows = allMonths(months).filter((k) => fromYm(k).year === year && k <= upto).map((k) => monthFlow(months, k));
  if (!flows.length) return null;
  const saved = flows.reduce((s, f) => s + f.saved, 0);
  const deposit = flows.reduce((s, f) => s + f.goalDeposit, 0);
  const last = flows.at(-1).month;
  const avg = saved / flows.length;
  const remaining = 12 - last;
  const out = { year, saved, deposit, avg, last, remaining, projected: saved + avg * remaining, goal: goal || null };
  if (!goal) return out;
  out.left = Math.max(0, goal - saved);
  if (saved >= goal) {
    let cum = 0;
    out.reached = flows.find((f) => (cum += f.saved) >= goal)?.month ?? last;
  } else if (avg > 0) {
    const m = last + Math.ceil((goal - saved) / avg);
    out.reach = m <= 12 ? m : null;
  }
  out.need = remaining > 0 ? out.left / remaining : null;
  return out;
}

// 올해 목표 문장: 페이스로 닿으면 그 달, 남은 달 필요 금액이 평소의 1.5배를 넘으면 연말 예상치로
export function paceText(p) {
  if (p.reached) return `올해 목표 ${won(p.goal)}를 ${p.reached}월에 넘었어요`;
  if (p.reach) return `지금 페이스면 ${p.reach}월에 올해 목표 ${won(p.goal)}를 넘어요`;
  if (!p.remaining) return `올해는 목표의 ${pct(p.saved, p.goal)}%인 ${won(p.saved)} 모았어요`;
  if (p.need > Math.max(p.avg, 0) * 1.5) return `이 페이스면 연말에 ${won(p.projected)}, 목표의 ${pct(p.projected, p.goal)}%예요`;
  return `올해 목표까지 ${won(p.left)} · 남은 ${p.remaining}달 월 ${won(p.need)}씩이면 돼요`;
}

// 비상금: 세부 이름에 '비상금'이 들어간 통장
export function emergency(f, settings) {
  const accs = f.accounts.filter((a) => a.cat === 'save' && a.sub.includes('비상금'));
  if (!accs.length) return null;
  const bal = accs.reduce((s, a) => s + a.bal, 0);
  const prev = accs.reduce((s, a) => s + (a.prevBal ?? a.bal), 0);
  const goal = settings.emergencyGoal || null;
  return { bal, prev, goal, pct: goal ? pct(bal, goal) : null };
}

// 올해 ISA 넣은 돈 / IRP 넣은 돈 vs 한도
export function limits(months, year, settings, upto = Infinity) {
  const ks = allMonths(months).filter((k) => fromYm(k).year === year && k <= upto);
  const dep = (re) => ks.reduce((s, k) => s + [...months.get(k).values()].filter((a) => re.test(a.sub)).reduce((t, a) => t + a.dep, 0), 0);
  const out = [];
  if (settings.isaLimitYear) out.push({ id: 'isa', name: 'ISA 연 납입 한도', used: dep(/ISA/i), limit: settings.isaLimitYear });
  if (settings.irpTaxLimit) out.push({ id: 'irp', name: 'IRP 세액공제 한도', used: dep(/IRP/i), limit: settings.irpTaxLimit });
  return out;
}

// 그 계좌에 거꾸로 몇 달 연속 넣었나
export function depositRun(months, key, k) {
  let n = 0;
  while (months.get(k - n)?.get(key)?.dep > 0) n += 1;
  return n;
}

export function records(months, goal) {
  const flows = allMonths(months).map((k) => monthFlow(months, k)).filter((f) => f.hasPrev);
  const best = flows.reduce((b, f) => (!b || f.saved > b.saved ? f : b), null);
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
  return { best, longest };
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
  const unplanned = f.spent - f.spentPlanned;
  const good = [];
  const look = [];
  const next = [];

  let title;
  if (!f.hasPrev) title = `${f.month}월부터 곳간 기록을 시작했어요`;
  else if (met && !unplanned) title = `${f.month}월은 목표를 채우고 꺼내 쓴 돈 없이 ${won(f.saved)} 모았어요`;
  else if (met) title = `${f.month}월은 목표를 채웠고, 꺼내 쓴 돈을 빼면 ${won(f.saved)} 모았어요`;
  else if (goal) title = `${f.month}월은 목표까지 ${won(goal - f.goalDeposit)} 모자랐어요`;
  else title = `${f.month}월에 실제로 ${won(f.saved)} 모았어요`;

  // 잘한 점
  if (met && streak >= 2) good.push({ emoji: '🌰', text: `${streak}개월 연속 목표 달성 중이에요` });
  else if (met) good.push({ emoji: '🌰', text: `월 목표 ${won(goal)}를 채웠어요` });
  if (f.hasPrev && avg != null && f.saved > avg * 1.05) good.push({ emoji: '📈', text: `최근 ${prevs.length}개월 평균보다 ${won(f.saved - avg)} 더 모았어요` });
  const steady = f.accounts.filter((a) => a.cat !== 'loan' && a.dep > 0).map((a) => ({ a, run: depositRun(months, a.key, k) })).sort((x, y) => y.run - x.run || y.a.dep - x.a.dep)[0];
  if (steady && steady.run >= 3 && good.length < 2) good.push({ emoji: '🧺', text: `${steady.a.sub}에 ${steady.run}개월째 꾸준히 넣고 있어요` });
  if (f.hasPrev && f.gain > 0 && good.length < 2) good.push({ emoji: '🌱', text: `투자에서 ${won(f.gain)} 불었어요` });

  // 살펴볼 점
  const outs = f.accounts.filter((a) => a.spent > 0 && !a.planned).sort((x, y) => y.spent - x.spent);
  for (const a of outs.slice(0, 1)) {
    const r = reasonOf(memos, f, a) || issueOf(memos, f);
    look.push({ emoji: '💸', text: `${a.sub}에서 ${won(a.spent)} 꺼냈어요${r ? ` (${r})` : ''}`, needReason: !r });
  }
  const em = emergency(f, settings);
  if (em?.goal && em.bal < em.goal && em.bal < em.prev) look.push({ emoji: '🛟', text: `비상금이 목표의 ${em.pct}%로 줄었어요 (${won(em.bal)} / ${won(em.goal)})` });
  if (goal && !met && look.length < 2) look.push({ emoji: '🎯', text: `정기 납입이 목표보다 ${won(goal - f.goalDeposit)} 적었어요` });
  if (f.hasPrev && f.gain < 0 && look.length < 2) look.push({ emoji: '🌧️', text: `투자 평가금이 ${won(-f.gain)} 줄었어요. 넣은 돈은 그대로예요` });

  // 다음 달 제안
  const pace = yearPace(months, f.year, settings.yearGoal, k);
  if (pace?.goal) {
    if (pace.reached) next.push({ emoji: '🏆', text: `올해 목표 ${won(pace.goal)}를 ${pace.reached}월에 이미 넘었어요` });
    else next.push({ emoji: '🗓️', text: paceText(pace) });
  }
  if (em?.goal && em.bal < em.goal) {
    // 비상금 통장에 평소 넣는 만큼 (없으면 20만)으로 몇 달이면 채우나
    const per = f.accounts.filter((a) => a.cat === 'save' && a.sub.includes('비상금')).reduce((t, a) => t + a.depRegular, 0) || 200000;
    next.push({ emoji: '🛟', text: `비상금 목표까지 ${won(em.goal - em.bal)} · 월 ${won(per)}씩 ${Math.ceil((em.goal - em.bal) / per)}개월` });
  }
  const irp = limits(months, f.year, settings, k).find((l) => l.id === 'irp');
  if (irp && f.month >= 9 && irp.used < irp.limit && next.length < 2) next.push({ emoji: '🧾', text: `IRP 세액공제 한도까지 ${won(irp.limit - irp.used)} 남았어요 (연말까지)` });

  return {
    f, title, avg, streak, met,
    good: good.slice(0, 2), look: look.slice(0, 2), next: next.slice(0, 2),
    unreasoned: f.accounts.filter((a) => a.spent > 0 && !reasonOf(memos, f, a)).length,
  };
}

