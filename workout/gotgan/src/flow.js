// 돈의 흐름 계산: 매달 계좌별 "넣은 돈"과 "잔액"만으로
//   꺼내 쓴 돈 = 넣은 돈 − 잔액 변화 (저축 통장)
//   투자 손익 = 잔액 변화 − 넣은 돈 (주식·연금. 투자 계좌에서는 꺼내 쓰지 않는다)
// 가용자산(현금·주식)과 장기자산(연금·주택)을 나눠 본다. 순자산 = 두 자산의 합 (집 시세는 넣지 않고 주택 지불금만).

export const GROUPS = {
  liquid: { name: '가용 자산', desc: '필요하면 꺼낼 수 있는 돈', cats: ['save', 'stock'] },
  locked: { name: '장기 자산', desc: '오래 묶어 두고 키우는 돈', cats: ['pension', 'house'] },
};
export const CAT_NAME = { save: '현금', stock: '주식', pension: '연금', house: '주택', loan: '대출' };
export const CAT_COLOR = { save: 'var(--c-save)', stock: 'var(--c-stock)', pension: 'var(--c-pension)', house: 'var(--c-house)', loan: 'var(--c-loan)' };
// 쓰려고 모으는 통장(용돈 개념): 모은 돈·순자산·목표에서 빼고 따로 본다
export const isSidePocket = (sub) => /여행/.test(sub);

export const groupOf = (cat) => (GROUPS.liquid.cats.includes(cat) ? 'liquid' : cat === 'loan' ? 'loan' : 'locked');
export const ym = (year, month) => year * 12 + month - 1;
export const fromYm = (k) => ({ year: Math.floor(k / 12), month: (k % 12) + 1 });
const accKey = (e) => `${e.cat}|${e.sub}|${e.who}`;

// 월별 · 계좌별로 묶는다. 한 달에 같은 계좌 행이 여러 개(정기 + 스팟)면 납입은 더하고 잔액은 정기 행 기준
export function indexMonths(entries) {
  const months = new Map();
  for (const e of entries) {
    const k = ym(e.year, e.month);
    if (!months.has(k)) months.set(k, new Map());
    const accs = months.get(k);
    const key = accKey(e);
    const a = accs.get(key) || { key, cat: e.cat, sub: e.sub, who: e.who, dep: 0, depRegular: 0, out: 0, move: 0, spentIn: null, bal: null, balSpot: null, principal: 0, realized: 0, descs: [] };
    if (e.spent != null) a.spentIn = (a.spentIn || 0) + e.spent; // 시트에 직접 적은 쓴 돈
    if (e.move) a.move += e.m; // 옮겨 온 돈(+)·옮겨 간 돈(−)은 따로 센다
    else if (e.m > 0) { a.dep += e.m; if (!e.spot) a.depRegular += e.m; } else if (e.m < 0) a.out += -e.m;
    if (e.spot || e.move) { if (e.bal) a.balSpot = e.bal; } else a.bal = e.bal;
    if (e.principal) a.principal = e.principal;
    a.realized += e.realized || 0;
    if (e.desc) a.descs.push(e.desc);
    accs.set(key, a);
  }
  for (const accs of months.values()) for (const a of accs.values()) if (a.bal == null) a.bal = a.balSpot ?? 0;
  return months;
}

// 한 달의 흐름. prev 가 없으면(첫 달) 잔액 변화를 몰라서 넣은 돈만 센다
// 쓰려고 모으는 통장(여행)은 side 로 따로 계산하고 합계에는 넣지 않는다
export function monthFlow(months, k) {
  const cur = months.get(k) || new Map();
  const prev = months.get(k - 1);
  const accounts = [];
  const side = [];
  const missing = [];
  for (const [key, p] of prev || []) if (!cur.has(key) && p.bal) missing.push(p);
  for (const a of cur.values()) {
    const p = prev?.get(a.key);
    const known = !!p;
    // 화면의 잔액 변화는 그대로(delta), 모으기·쓰기·투자로 나눌 때는 옮긴 돈을 뺀 변화(d)
    const delta = known ? a.bal - p.bal : null;
    const d = known ? delta - a.move : null;
    const row = { ...a, group: groupOf(a.cat), prevBal: p?.bal ?? null, delta, d, saved: 0, spent: 0, gain: 0, repaid: 0, known };
    if (a.cat === 'loan') {
      row.repaid = known ? p.bal - a.bal : 0;
    } else if (a.spentIn != null) {
      // 시트 '쓴 돈' 열에 직접 적었으면 그대로 쓴다. 저축 통장은 남는 차이가 이자·기타(투자 수익)로 보인다
      row.spent = a.spentIn;
      if (a.cat === 'save' || a.cat === 'house') row.saved = known ? d : a.dep - a.spentIn;
      else { row.saved = a.dep - a.spentIn; row.gain = known ? d - row.saved : 0; }
    } else if (!known) {
      // 새 계좌: 넣은 돈만 모은 돈 (옮겨 온 돈은 빼고)
      row.saved = a.dep - a.out;
      row.spent = a.out;
    } else if (a.cat === 'save') {
      // 저축 통장: 잔액이 넣은 만큼 안 늘었으면 그만큼 꺼내 쓴 것 (시트에 음수 납입으로 적은 출금 포함). 더 늘었으면(이자) 모은 돈
      row.spent = Math.max(0, a.dep - d);
      row.saved = d;
    } else if (a.cat === 'house') {
      row.saved = d;
    } else {
      // 주식·연금: 넣은 돈은 모은 돈, 나머지 변화는 손익. 시트에 출금(음수 납입)을 적었으면 쓴 돈
      row.spent = a.out;
      row.saved = a.dep - a.out;
      row.gain = d - row.saved;
    }
    (isSidePocket(a.sub) ? side : accounts).push(row);
  }
  const assets = accounts.filter((a) => a.cat !== 'loan');
  const sum = (list, f) => list.reduce((s, a) => s + (f(a) || 0), 0);
  const by = (g) => assets.filter((a) => a.group === g);
  const bal = (list) => sum(list, (a) => a.bal);
  const loan = accounts.filter((a) => a.cat === 'loan');
  return {
    k,
    ...fromYm(k),
    hasPrev: !!prev,
    accounts,
    side,
    missing,
    deposit: sum(assets, (a) => a.dep),
    goalDeposit: sum(assets, (a) => a.depRegular),
    spent: sum(assets, (a) => a.spent),
    saved: sum(assets, (a) => a.saved),
    gain: sum(assets, (a) => a.gain),
    liquid: { saved: sum(by('liquid'), (a) => a.saved), bal: bal(by('liquid')) },
    locked: { saved: sum(by('locked'), (a) => a.saved), bal: bal(by('locked')) },
    netWorth: bal(assets),
    // 순자산 변화: 새 계좌는 잔액 전부가 늘어난 것
    netChange: prev ? sum(assets, (a) => a.delta ?? a.bal) : null,
    // 총 모은 돈 = 순자산이 늘어난 만큼에서 옮긴 돈(이동)을 뺀 것. 첫 달은 넣은 돈
    grown: grownOf(assets, !!prev),
    moved: sum(assets, (a) => a.move),
    // 투자 수익 = 총 모은 돈 − 모은 돈 + 쓴 돈 (주식·연금 평가 변화와 이자). 화면의 네 숫자가 항상 맞아떨어지게
    profit: grownOf(assets, !!prev) - sum(assets, (a) => a.dep) + sum(assets, (a) => a.spent),
    loanBal: loan.length ? bal(loan) : null,
    loanRepaid: sum(loan, (a) => a.repaid),
    sideBal: bal(side),
    sideDep: sum(side, (a) => a.dep),
    sideSpent: sum(side, (a) => a.spent),
  };
}

function grownOf(assets, hasPrev) {
  return assets.reduce((t, a) => t + ((hasPrev ? a.d : null) ?? a.saved), 0);
}

export function allMonths(months) {
  return [...months.keys()].sort((a, b) => a - b);
}

// 한 해 합계. 1월은 작년 12월과 비교해서 계산된다
export function yearFlow(months, year) {
  const list = allMonths(months).filter((k) => fromYm(k).year === year).map((k) => monthFlow(months, k));
  const sum = (f) => list.reduce((s, m) => s + f(m), 0);
  return {
    year,
    months: list,
    deposit: sum((m) => m.deposit),
    goalDeposit: sum((m) => m.goalDeposit),
    spent: sum((m) => m.spent),
    sideSpent: sum((m) => m.sideSpent),
    saved: sum((m) => m.saved),
    gain: sum((m) => m.gain),
    liquidSaved: sum((m) => m.liquid.saved),
    lockedSaved: sum((m) => m.locked.saved),
    loanRepaid: sum((m) => m.loanRepaid),
  };
}

// 꺼내 쓴 돈의 사유: 직접 남긴 메모 > 시트 스팟 설명
export const reasonKey = (sub) => `out:${sub}`;
export const ISSUE_KEY = 'issue';
export function reasonOf(memos, flow, acc) {
  return memos[`${flow.year}-${flow.month}|${reasonKey(acc.sub)}`] || acc.descs.join(', ') || '';
}
export function issueOf(memos, flow) {
  return memos[`${flow.year}-${flow.month}|${ISSUE_KEY}`] || '';
}

const EMOJI = [
  [/병원|치과|약|수술|건강|검진/, '🏥'], [/여행|항공|호텔|숙소|휴가/, '✈️'], [/결혼|축의|조의|경조|장례|부조/, '💐'],
  [/이사|집|인테리어|관리비|수리/, '🏠'], [/차|자동차|주유|보험/, '🚗'], [/선물|생일|기념/, '🎁'], [/세금|세무|연말정산|재산세/, '🧾'],
  [/가전|가구|전자|폰|노트북/, '🛋️'], [/학원|교육|강의|책/, '📚'], [/명절|부모|용돈/, '🧧'],
];
export function emojiFor(text) {
  for (const [re, e] of EMOJI) if (re.test(text || '')) return e;
  return '💸';
}

// 그 달을 한 줄로 설명하는 이슈: 직접 쓴 한 줄 > 가장 큰 꺼내 쓴 돈
export function headline(memos, flow) {
  const issue = issueOf(memos, flow);
  if (issue) return { emoji: emojiFor(issue), text: issue };
  const outs = flow.accounts.filter((a) => a.spent > 0).sort((a, b) => b.spent - a.spent);
  if (!outs.length) return null;
  const r = reasonOf(memos, flow, outs[0]);
  return { emoji: r ? emojiFor(r) : '💸', text: r || `${outs[0].sub}에서 꺼냄`, amount: outs[0].spent };
}
