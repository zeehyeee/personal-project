// 시트를 연결하기 전 보여주는 예시 데이터 (실제 금액 아님). 시트 House 탭과 같은 모양으로 만든다
const ACCOUNTS = [
  ['저축', '비상금 통장', 'with', 100000, 1500000],
  ['저축', '여행 통장', 'with', 200000, 300000],
  ['주식', '주식 (개인)', '짝꿍', 0, 12000000],
  ['주식', '주식 (함께)', 'with', 600000, 2000000],
  ['연금', 'ISA', 'with', 600000, 2000000],
  ['연금', 'IRP', '나', 100000, 6000000],
  ['연금', '퇴직연금', '짝꿍', 100000, 300000],
  ['주택납입', '주택 지불금', 'with', 720000, 250000000],
  ['잔여대출', '잔여 상환액', 'with', 0, 300000000],
];
// [연, 월, 세부, 금액, 설명]: 시트에 음수 납입(스팟성)으로 적은 출금
const OUTS = [[2026, 7, '비상금 통장', 1200000, '병원비 (검사)'], [2026, 9, '비상금 통장', 400000, ''], [2026, 3, '여행 통장', 900000, '오사카 여행'], [2026, 10, '여행 통장', 300000, '']];
// [연, 월, 세부, 금액, 설명]: 스팟성 추가 납입 (성과급 등)
const EXTRAS = [[2026, 2, '주식 (함께)', 5000000, '성과급 일부'], [2026, 2, '비상금 통장', 2000000, '성과급 일부']];
// [연, 월, 세부]: 그달 넣지 못한 계좌 (목표 미달 달 예시)
const SKIPS = [[2026, 5, '주식 (함께)'], [2026, 8, 'ISA']];
const MOVE = [0.012, -0.02, 0.03, 0.008, -0.035, 0.025, 0.015, 0.01, -0.012, 0.04, 0.006, -0.01, 0.02, 0.018];

export const DEMO_MEMOS = [
  { 연도: 2026, 월: 9, 항목: 'issue', 메모: '친구 결혼식 축의금' },
];
export const DEMO_SETTINGS = [
  { 키: 'monthGoal', 값: 2000000 }, { 키: 'yearGoal', 값: 25000000 }, { 키: 'totalLoan', 값: 305000000 },
  { 키: 'loanStart', 값: '2025-08' }, { 키: 'loanEnd', 값: '2055-08' }, { 키: 'bank', 값: '예시은행' },
  { 키: 'longGoal', 값: 400000000 }, { 키: 'longGoalDate', 값: '2030-12' },
  { 키: 'monthlyIncome', 값: 7000000 }, { 키: 'monthlyFixed', 값: 4500000 }, { 키: 'bonusYear', 값: 7000000 }, { 키: 'bonusMonth', 값: 2 },
  { 키: 'emergencyGoal', 값: 5000000 }, { 키: 'isaLimitYear', 값: 20000000 }, { 키: 'irpTaxLimit', 값: 9000000 },
  { 키: 'targetStockRatio', 값: 40 }, { 키: 'targetSaveRatio', 값: 10 }, { 키: 'targetPensionRatio', 값: 50 },
];

export function demoHouse() {
  const rows = [];
  const bal = Object.fromEntries(ACCOUNTS.map((a) => [a[1], a[4]]));
  const principal = Object.fromEntries(ACCOUNTS.map((a) => [a[1], Math.round(a[4] * 0.85)]));
  let i = 0;
  for (let k = 2025 * 12 + 9; k <= 2026 * 12 + 10; k++, i++) {
    const year = Math.floor(k / 12);
    const month = (k % 12) + 1;
    for (const [cat, sub, who, base] of ACCOUNTS) {
      const pay = SKIPS.some((x) => x[0] === year && x[1] === month && x[2] === sub) ? 0 : base;
      const out = OUTS.find((o) => o[0] === year && o[1] === month && o[2] === sub);
      const extra = EXTRAS.find((o) => o[0] === year && o[1] === month && o[2] === sub);
      const add = pay + (extra?.[3] || 0) - (out?.[3] || 0);
      const invest = cat === '주식' || cat === '연금';
      if (cat === '잔여대출') bal[sub] -= 720000;
      else if (invest) bal[sub] = Math.round((bal[sub] + add) * (1 + MOVE[i] * (cat === '주식' ? 1 : 0.3)));
      else bal[sub] += add;
      if (invest) principal[sub] += add;
      rows.push({ 연도: year, 월: month, 항목: cat, 세부: sub, 주체: who, 납입: pay, 평가금액: bal[sub], ...(invest ? { 원금누계: principal[sub] } : {}), 구분: '정기성' });
      if (extra) rows.push({ 연도: year, 월: month, 항목: cat, 세부: sub, 주체: who, 납입: extra[3], 평가금액: '', 구분: '스팟성', '스팟 설명': extra[4] });
      if (out) rows.push({ 연도: year, 월: month, 항목: cat, 세부: sub, 주체: who, 납입: -out[3], 평가금액: '', 구분: '스팟성', '스팟 설명': out[4] });
    }
  }
  return rows;
}
