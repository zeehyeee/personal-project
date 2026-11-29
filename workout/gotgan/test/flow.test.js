import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHouse, parseMemos, parseSettings } from '../src/sheet.js';
import { indexMonths, monthFlow, yearFlow, ym, headline, emojiFor } from '../src/flow.js';
import { won, signed } from '../src/fmt.js';

// 시트 House 탭 모양 그대로 (금액은 예시)
const row = (y, m, cat, sub, who, pay, bal, extra = {}) => ({ 연도: y, 월: m, 항목: cat, 세부: sub, 주체: who, 납입: pay, 평가금액: bal, ...extra });
const HOUSE = [
  row(2026, 1, '저축', '비상금 통장', 'with', 200000, 1000000),
  row(2026, 1, '저축', '여행 통장', 'with', 200000, 400000),
  row(2026, 1, '주식', '주식 (함께)', 'with', 600000, 3000000, { 원금누계: 2800000 }),
  row(2026, 1, '연금', 'IRP', '나', 100000, 9500000),
  row(2026, 1, '주택납입', '주택 지불금', 'with', 690000, 331000000),
  row(2026, 1, '잔여대출', '잔여 상환액', 'with', 0, 491900000),
  // 2월: 비상금에서 병원비 80만, 여행 통장에서 30만, 주식은 10만 이익
  row(2026, 2, '저축', '비상금 통장', 'with', 200000, 400000),
  row(2026, 2, '저축', '여행 통장', 'with', 200000, 300000),
  row(2026, 2, '주식', '주식 (함께)', 'with', 600000, 3700000, { 원금누계: 3400000 }),
  row(2026, 2, '연금', 'IRP', '나', 100000, 9600000),
  row(2026, 2, '주택납입', '주택 지불금', 'with', 690000, 331690000),
  row(2026, 2, '잔여대출', '잔여 상환액', 'with', 0, 491210000),
  { 연도: '총계', 월: '', 항목: '', 세부: '' },
];

const months = indexMonths(parseHouse(HOUSE));

test('시트 행 → 기록 (총계 행은 버림, 항목 이름 → 종류)', () => {
  const es = parseHouse(HOUSE);
  assert.equal(es.length, 12);
  assert.deepEqual([...new Set(es.map((e) => e.cat))].sort(), ['house', 'loan', 'pension', 'save', 'stock']);
});

test('꺼내 쓴 돈 = 넣은 돈 − 잔액 변화, 투자는 손익, 여행 통장은 따로', () => {
  const f = monthFlow(months, ym(2026, 2));
  const acc = (sub) => f.accounts.find((a) => a.sub === sub);
  assert.equal(acc('비상금 통장').spent, 800000);
  assert.equal(acc('여행 통장'), undefined);
  assert.equal(f.side[0].sub, '여행 통장');
  assert.equal(f.sideSpent, 300000);
  assert.equal(f.sideBal, 300000);
  assert.equal(acc('주식 (함께)').gain, 100000);
  assert.equal(acc('주식 (함께)').spent, 0);
  assert.equal(f.deposit, 1590000); // 여행 20만 빼고
  assert.equal(f.spent, 800000);
  assert.equal(f.saved, 790000); // 159만 넣고 80만 씀
  assert.equal(f.gain, 100000);
  assert.equal(f.netChange, 890000);
  assert.equal(f.netWorth, 400000 + 3700000 + 9600000 + 331690000);
  assert.equal(f.loanRepaid, 690000);
});

test('가용자산(현금·주식)과 장기자산(연금·주택)', () => {
  const f = monthFlow(months, ym(2026, 2));
  assert.equal(f.liquid.saved, -600000 + 600000); // 비상금 −60만, 주식 +60만
  assert.equal(f.locked.saved, 100000 + 690000);
  assert.equal(f.liquid.bal, 400000 + 3700000);
});

test('시트에 적은 출금(음수 납입)·성과급(스팟 납입)', () => {
  const m = indexMonths(parseHouse([...HOUSE,
    row(2026, 3, '저축', '비상금 통장', 'with', 200000, 300000),
    row(2026, 3, '저축', '비상금 통장', 'with', -300000, '', { 구분: '스팟성', '스팟 설명': '치과 치료' }),
    row(2026, 3, '주식', '주식 (함께)', 'with', 600000, 4300000),
    row(2026, 3, '주식', '주식 (함께)', 'with', 10000000, '', { 구분: '스팟성', '스팟 설명': '성과급' })]));
  const f = monthFlow(m, ym(2026, 3));
  const a = f.accounts.find((x) => x.sub === '비상금 통장');
  assert.equal(a.bal, 300000);
  assert.equal(a.spent, 300000);
  assert.equal(f.goalDeposit, 800000); // 성과급은 정기 납입이 아니다
  assert.equal(f.deposit, 10800000);
  assert.deepEqual(headline({}, f), { emoji: '🏥', text: '치과 치료', amount: 300000 });
});

test('첫 달은 비교할 지난달이 없어 넣은 돈만 모은 돈으로', () => {
  const f = monthFlow(months, ym(2026, 1));
  assert.equal(f.hasPrev, false);
  assert.equal(f.spent, 0);
  assert.equal(f.saved, f.deposit);
  assert.equal(f.netChange, null);
});

test('이번 달에 아직 안 적은 계좌는 미입력으로', () => {
  const m = indexMonths(parseHouse([...HOUSE, row(2026, 3, '저축', '비상금 통장', 'with', 200000, 600000)]));
  const f = monthFlow(m, ym(2026, 3));
  assert.equal(f.missing.length, 5);
  assert.equal(f.spent, 0);
});

test('한 달 이슈: 직접 쓴 한 줄 > 예상 밖 지출 사유', () => {
  const f = monthFlow(months, ym(2026, 2));
  assert.equal(headline({}, f).text, '비상금 통장에서 꺼냄');
  assert.equal(headline({ '2026-2|out:비상금 통장': '병원비' }, f).emoji, '🏥');
  assert.equal(headline({ '2026-2|issue': '오사카 여행' }, f).text, '오사카 여행');
  assert.equal(emojiFor('축의금'), '💐');
});

test('한 해 합계', () => {
  const y = yearFlow(months, 2026);
  assert.equal(y.months.length, 2);
  assert.equal(y.spent, 800000);
  assert.equal(y.deposit, 1590000 * 2);
  assert.equal(y.sideSpent, 300000);
});

test('메모·설정 탭', () => {
  const memos = parseMemos([{ 연도: 2026, 월: 2, 항목: 'issue', 메모: '첫 메모' }, { 연도: 2026, 월: 2, 항목: 'issue', 메모: '고친 메모' }, { 연도: 2026, 월: 3, 항목: 'x', 메모: '' }]);
  assert.deepEqual(memos, { '2026-2|issue': '고친 메모' });
  const s = parseSettings([{ 키: 'monthGoal', 값: '2500000' }, { 키: 'loanStart', 값: '2025-10' }]);
  assert.equal(s.monthGoal, 2500000);
  assert.equal(s.loanStart, '2025-10');
  assert.equal(s.yearGoal, null);
});

test('금액 표기', () => {
  assert.equal(won(331690000), '3.32억');
  assert.equal(won(2500000), '250만');
  assert.equal(signed(-800000), '−80만');
  assert.equal(signed(5000), '+5,000원');
  assert.equal(won(100000000), '1억');
});

test('목표 연속·올해 페이스·장기 목표·저축률·비상금·한도·손볼 것', async () => {
  const { goalStreak, yearPace, longPace, savingsRate, emergency, limits, todos, records, investCheck, fullSummary } = await import('../src/insights.js');
  const goal = 1500000;
  const f2 = monthFlow(months, ym(2026, 2));
  assert.equal(goalStreak(months, goal, ym(2026, 2)), 2);
  assert.equal(goalStreak(months, 2000000, ym(2026, 2)), 0);
  // 연 목표는 모은 돈(넣은 돈) 기준: 1월 159만, 2월 159만 → 평균 159만. 남은 10달 + 성과급(3월) 1,000만
  const pace = yearPace(months, 2026, { yearGoal: 20000000, bonusYear: 10000000, bonusMonth: 3 });
  assert.equal(pace.saved, 1590000 * 2);
  assert.equal(pace.remaining, 10);
  assert.equal(pace.bonus, 10000000);
  assert.equal(Math.round(pace.projected), 3180000 + 1590000 * 10 + 10000000);
  assert.equal(pace.reach, 7);
  assert.equal(Math.round(pace.ahead), 3180000 - Math.round(20000000 * 2 / 12));
  assert.deepEqual(pace.series.map((x) => x.grown), [1590000, 890000]);
  assert.deepEqual(pace.series.map((x) => x.cumSave), [1590000, 1590000 * 2 - 800000]); // 2월 비상금 80만 씀
  assert.equal(pace.grown, 1590000 + 890000);
  const noBonus = yearPace(months, 2026, { yearGoal: 20000000, bonusYear: 10000000, bonusMonth: 2 });
  assert.equal(noBonus.bonus, 0); // 이미 지난 달이면 더하지 않는다
  const lp = longPace(months, { longGoal: 400000000, longGoalDate: '2030-12' }, ym(2026, 2));
  assert.equal(lp.monthsLeft, ym(2030, 12) - ym(2026, 2));
  assert.equal(lp.avg, 1190000); // 1월·2월 (모은 돈 − 쓴 돈) 평균
  const { requiredRate } = await import('../src/insights.js');
  assert.equal(requiredRate(100, 10, 12, 200), 0); // 저축만으로 220 → 필요 없음
  const r = requiredRate(1000, 0, 12, 1100); // 1년에 10%
  assert.ok(Math.abs(r - 0.1) < 1e-6);
  assert.equal(requiredRate(1, 0, 12, 1e9), null);
  assert.equal(lp.left, 400000000 - f2.netWorth);
  assert.equal(savingsRate(f2, { monthlyIncome: 8900000 }), 0.1);
  assert.deepEqual(emergency(f2, { emergencyGoal: 1000000, monthlyFixed: 200000 }), { bal: 400000, prev: 1000000, goal: 1000000, pct: 40, months: 2, fixed: 200000, regular: 200000 });
  assert.deepEqual(limits(months, 2026, { irpTaxLimit: 9000000 }).map((l) => l.used), [200000]);
  const settings = { monthGoal: goal, yearGoal: 10000000, emergencyGoal: 1000000, monthlyFixed: 1000000 };
  const t = todos({ months, memos: {}, settings }, ym(2026, 2));
  assert.match(t[0].text, /비상금이 필수 고정지출 0\.4개월치/);
  assert.match(t.at(-1).text, /쓴 돈 1건의 사유가 비어 있어요/);
  assert.equal(todos({ months, memos: { '2026-2|out:비상금 통장': '병원비' }, settings: {} }, ym(2026, 2)).length, 0);
  assert.equal(records(months, goal).longest, 2);
  const c = investCheck({ months, settings: { targetStockRatio: 10 } }, ym(2026, 2));
  assert.equal(c.ratios[0].name, '주식');
  assert.equal(Math.round(c.stockRet * 1000), Math.round((3700000 - 3400000) / 3400000 * 1000));
  assert.match(fullSummary({ months, settings: {} }, ym(2026, 2)), /주식 \(함께\): 원금 340만 → 370만/);
});

test('이동: 계좌 사이에 옮긴 돈은 모은 돈·쓴 돈이 아니다', () => {
  const m = indexMonths(parseHouse([...HOUSE,
    // 3월: 퇴직금 전환(새 계좌, 이동), 주식 매도 85만 중 80만은 비상금으로 다시 저축(이동), 5만은 실제로 씀
    row(2026, 3, '연금', '퇴직금 DC', '나', 15000000, 15000000, { 구분: '이동' }),
    row(2026, 3, '주식', '주식 (함께)', 'with', 0, 2850000),
    row(2026, 3, '주식', '주식 (함께)', 'with', -800000, '', { 구분: '이동' }),
    row(2026, 3, '주식', '주식 (함께)', 'with', -50000, '', { 구분: '스팟성', '스팟 설명': '생활비' }),
    row(2026, 3, '저축', '비상금 통장', 'with', 0, 1200000),
    row(2026, 3, '저축', '비상금 통장', 'with', 800000, '', { 구분: '이동' })]));
  const f = monthFlow(m, ym(2026, 3));
  assert.equal(f.deposit, 0);
  assert.equal(f.spent, 50000);
  assert.equal(f.moved, 15000000);
  assert.equal(f.netChange, 15000000 + (2850000 - 3700000) + (1200000 - 400000));
  assert.equal(f.grown, -50000); // 옮긴 돈을 빼면 5만 쓴 것만 남는다
  assert.equal(f.profit, 0);
});

test('시트 쓴 돈 열: 적으면 그대로, 비우면 잔액으로 추정', () => {
  const rows = [
    { 연도: 2026, 월: 1, 항목: '저축', 세부: '비상금 통장', 주체: 'with', 납입: 500000, 평가금액: 1000000, 구분: '정기성' },
    { 연도: 2026, 월: 2, 항목: '저축', 세부: '비상금 통장', 주체: 'with', 납입: 500000, 평가금액: 1200000, 구분: '정기성', '쓴 돈': 250000 },
    { 연도: 2026, 월: 3, 항목: '저축', 세부: '비상금 통장', 주체: 'with', 납입: 500000, 평가금액: 1400000, 구분: '정기성', '쓴 돈': '' },
  ];
  const m = indexMonths(parseHouse(rows));
  const feb = monthFlow(m, ym(2026, 2));
  assert.equal(feb.spent, 250000);
  assert.equal(feb.grown, 200000);
  assert.equal(feb.profit, 200000 - 500000 + 250000); // 직접 적은 것보다 덜 늘어난 5만은 이자·기타(−)
  assert.equal(monthFlow(m, ym(2026, 3)).spent, 300000); // 비우면 추정
});
