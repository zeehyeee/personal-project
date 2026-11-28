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

test('꺼내 쓴 돈 = 넣은 돈 − 잔액 변화, 투자는 손익으로', () => {
  const f = monthFlow(months, ym(2026, 2));
  const acc = (sub) => f.accounts.find((a) => a.sub === sub);
  assert.equal(acc('비상금 통장').spent, 800000);
  assert.equal(acc('여행 통장').spent, 300000);
  assert.equal(acc('여행 통장').planned, true);
  assert.equal(acc('주식 (함께)').gain, 100000);
  assert.equal(acc('주식 (함께)').spent, 0);
  assert.equal(f.deposit, 1790000);
  assert.equal(f.spent, 1100000);
  assert.equal(f.spentPlanned, 300000);
  assert.equal(f.saved, 690000); // 179만 넣고 110만 씀
  assert.equal(f.gain, 100000);
  assert.equal(f.netChange, 790000);
  assert.equal(f.loanRepaid, 690000);
});

test('쓸 수 있는 돈(현금·주식)과 묶인 돈(연금·주택)', () => {
  const f = monthFlow(months, ym(2026, 2));
  assert.equal(f.liquid.saved, -600000 + 600000 - 100000 + 0); // 비상금 −60만, 여행 −10만, 주식 +60만
  assert.equal(f.locked.saved, 100000 + 690000);
  assert.equal(f.liquid.bal, 400000 + 300000 + 3700000);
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

test('시트에 출금(음수 납입)·스팟 설명을 적었으면 사유로 쓴다', () => {
  const m = indexMonths(parseHouse([...HOUSE,
    row(2026, 3, '저축', '비상금 통장', 'with', 200000, 300000),
    row(2026, 3, '저축', '비상금 통장', 'with', -300000, 0, { 구분: '스팟성', '스팟 설명': '치과 치료' })]));
  const f = monthFlow(m, ym(2026, 3));
  const a = f.accounts.find((x) => x.sub === '비상금 통장');
  assert.equal(a.bal, 300000);
  assert.equal(a.spent, 300000);
  assert.deepEqual(headline({}, f), { emoji: '🏥', text: '치과 치료', amount: 300000 });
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
  assert.equal(y.spent, 1100000);
  assert.equal(y.deposit, 1790000 * 2);
});

test('메모·설정 탭', () => {
  const memos = parseMemos([{ 연도: 2026, 월: 2, 항목: 'issue', 메모: '첫 메모' }, { 연도: 2026, 월: 2, 항목: 'issue', 메모: '고친 메모' }, { 연도: 2026, 월: 3, 항목: 'x', 메모: '' }]);
  assert.deepEqual(memos, { '2026-2|issue': '고친 메모' });
  const s = parseSettings([{ 키: 'monthGoal', 값: '2200000' }, { 키: 'loanStart', 값: '2025-10' }]);
  assert.equal(s.monthGoal, 2200000);
  assert.equal(s.loanStart, '2025-10');
  assert.equal(s.yearGoal, null);
});

test('금액 표기', () => {
  assert.equal(won(331690000), '3.32억');
  assert.equal(won(2200000), '220만');
  assert.equal(signed(-800000), '−80만');
  assert.equal(signed(5000), '+5,000원');
  assert.equal(won(100000000), '1억');
});

test('목표 연속·올해 페이스·비상금·한도·리포트', async () => {
  const { monthStatus, goalStreak, yearPace, emergency, limits, report, records } = await import('../src/insights.js');
  const goal = 1700000;
  const f2 = monthFlow(months, ym(2026, 2));
  assert.deepEqual(monthStatus(f2, goal), { kind: 'done', met: true, out: 'out' });
  assert.equal(goalStreak(months, goal, ym(2026, 2)), 2);
  assert.equal(goalStreak(months, 2000000, ym(2026, 2)), 0);
  const pace = yearPace(months, 2026, 10000000);
  assert.equal(pace.saved, 1790000 + 690000);
  assert.equal(pace.remaining, 10);
  assert.equal(pace.reach, 9); // 월평균 124만이면 9월에 1,000만을 넘는다
  assert.equal(Math.round(pace.need), Math.round((10000000 - 2480000) / 10));
  assert.deepEqual(emergency(f2, { emergencyGoal: 1000000 }), { bal: 400000, prev: 1000000, goal: 1000000, pct: 40 });
  assert.deepEqual(limits(months, 2026, { irpTaxLimit: 9000000 }).map((l) => l.used), [200000]);
  const r = report({ months, memos: {}, settings: { monthGoal: goal, yearGoal: 10000000, emergencyGoal: 1000000 } }, ym(2026, 2));
  assert.match(r.title, /목표를 채웠고/);
  assert.equal(r.look[0].needReason, true);
  assert.match(r.look[1].text, /비상금이 목표의 40%/);
  assert.equal(r.unreasoned, 2);
  assert.equal(records(months, goal).longest, 2);
});
