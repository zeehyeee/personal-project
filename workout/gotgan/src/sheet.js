// 구글 시트(기존 곳간 Apps Script 웹 앱)에서 읽고, 행을 앱에서 쓰는 모양으로 바꾼다.
// 시트 구조는 기존 곳간 그대로: House(월별 계좌 기록), Memos, LoanRates, Settings 탭

const CAT_REV = { 주식: 'stock', 저축: 'save', 연금: 'pension', 주택납입: 'house', 잔여대출: 'loan' };
const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const int = (v) => parseInt(String(v ?? '').replace(/[^0-9]/g, ''), 10) || 0;
const str = (v) => String(v ?? '').trim();
// 시트 날짜 → 'YYYY-MM-DD'. 시트가 날짜 칸을 UTC 시각(…T15:00:00Z)으로 보내면 한국 날짜로 되돌린다
export function dateStr(v) {
  const s = str(v);
  if (!s) return '';
  if (/^\d{4}-\d{1,2}(-\d{1,2})?$/.test(s)) return s.split('-').map((x, i) => (i ? x.padStart(2, '0') : x)).join('-');
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const ymStr = (v) => dateStr(v).slice(0, 7);

// House 탭 한 행 → 기록 1건. 총계 행·빈 행은 버린다
export function parseHouse(rows) {
  return (rows || [])
    .filter((r) => r['연도'] && r['월'] && !String(r['연도']).includes('총계') && !String(r['월']).includes('총계'))
    .map((r) => {
      const catRaw = str(r['항목']);
      const principal = num(r['원금누계']);
      return {
        year: int(r['연도']),
        month: int(r['월']),
        cat: CAT_REV[catRaw.replace(/\s/g, '')] || 'save',
        catName: catRaw,
        sub: str(r['세부']),
        who: str(r['주체']) || 'with',
        m: Math.round(num(r['납입'])),
        bal: num(r['평가금액']) || principal,
        principal,
        realized: num(r['실현수익']),
        // '쓴 돈' 열(선택): 직접 적은 쓴 돈. 비어 있으면 null → 잔액으로 추정
        spent: str(r['쓴 돈']) === '' ? null : Math.round(num(r['쓴 돈'])),
        spot: str(r['구분']) === '스팟성',
        // 계좌 사이에 옮긴 돈 (퇴직금 전환, 매도 후 다시 저축 등): 모은 돈·쓴 돈이 아니다
        move: str(r['구분']) === '이동',
        desc: str(r['스팟 설명']),
      };
    })
    .filter((e) => e.year && e.month >= 1 && e.month <= 12 && e.sub);
}

// Memos 탭: 같은 (연, 월, 항목)이 여러 줄이면 아래 줄(나중 것)이 이긴다. 빈 메모는 지운 것
export function parseMemos(rows) {
  const out = {};
  for (const r of rows || []) {
    const year = int(r['연도']);
    const month = int(r['월']);
    const key = str(r['항목']);
    if (!year || !month || !key) continue;
    out[`${year}-${month}|${key}`] = str(r['메모']);
  }
  for (const k of Object.keys(out)) if (!out[k]) delete out[k];
  return out;
}

export function parseSettings(rows) {
  const out = {};
  for (const r of rows || []) {
    const k = str(r['키']);
    if (k) out[k] = r['값'];
  }
  const n = (k) => (out[k] === undefined || out[k] === '' ? null : num(out[k]));
  return {
    monthGoal: n('monthGoal'),
    yearGoal: n('yearGoal'),
    totalLoan: n('totalLoan'),
    buyPrice: n('buyPrice'),
    loanStart: out.loanStart ? ymStr(out.loanStart) : null,
    loanEnd: out.loanEnd ? ymStr(out.loanEnd) : null,
    loanEndDate: out.loanEnd ? dateStr(out.loanEnd) : null,
    monthlyPrincipal: n('monthlyPrincipal'),
    monthlyTotal: n('monthlyTotal'),
    bank: out.bank ? str(out.bank) : '',
    emergencyGoal: n('emergencyGoal'),
    isaLimitYear: n('isaLimitYear'),
    irpTaxLimit: n('irpTaxLimit'),
    longGoal: n('longGoal'),
    longGoalDate: out.longGoalDate ? ymStr(out.longGoalDate) : null,
    monthlyIncome: n('monthlyIncome'),
    monthlyFixed: n('monthlyFixed'),
    bonusYear: n('bonusYear'),
    bonusMonth: n('bonusMonth'),
    // AI 요약용: 평가액을 업데이트하지 않는 사람(쉼표로 여러 명), 자유 메모
    noUpdateWho: out.noUpdateWho ? str(out.noUpdateWho).split(',').map((x) => x.trim()).filter(Boolean) : [],
    aiNote: out.aiNote ? str(out.aiNote) : '',
    targetStockRatio: n('targetStockRatio'),
    targetSaveRatio: n('targetSaveRatio'),
    targetPensionRatio: n('targetPensionRatio'),
  };
}

export function parseLoanRates(rows) {
  return (rows || []).filter((r) => r['시작월']).map((r) => ({
    start: ymStr(r['시작월']),
    end: r['종료월'] ? ymStr(r['종료월']) : null,
    rate: num(r['금리']),
  }));
}

async function readTab(url, sheet) {
  const res = await fetch(`${url}?action=read&sheet=${encodeURIComponent(sheet)}`);
  const json = await res.json();
  if (json.result !== 'success') throw new Error(`${sheet}: ${json.error || json.message || 'read failed'}`);
  return json.data || [];
}

// 네 탭을 한꺼번에 읽는다. House 를 못 읽으면 실패, 나머지는 없어도 된다
export async function loadAll(url) {
  const [house, memos, rates, settings] = await Promise.allSettled(
    ['House', 'Memos', 'LoanRates', 'Settings'].map((s) => readTab(url, s)),
  );
  if (house.status !== 'fulfilled') throw house.reason;
  const ok = (r) => (r.status === 'fulfilled' ? r.value : []);
  return {
    entries: parseHouse(house.value),
    memos: parseMemos(ok(memos)),
    loanRates: parseLoanRates(ok(rates)),
    settings: parseSettings(ok(settings)),
  };
}

// 메모 저장: 기존 곳간 Apps Script 의 saveMemo 를 그대로 쓴다 (응답을 못 읽는 방식이라 저장 뒤 다시 읽어 확인)
export async function saveMemo(url, { year, month, key, memo }) {
  const p = new URLSearchParams({ action: 'saveMemo', year: String(year), month: String(month), cat: key, memo });
  await fetch(`${url}?${p}`, { method: 'GET', mode: 'no-cors' });
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r, 1200 + i * 800));
    try {
      const memos = parseMemos(await readTab(url, 'Memos'));
      if ((memos[`${year}-${month}|${key}`] || '') === memo) return memos;
    } catch { /* 다시 시도 */ }
  }
  throw new Error('시트에서 확인되지 않았어요');
}

// 쓴 돈 사유: House 탭 그 달·그 계좌 행의 '스팟 설명' 칸에 쓴다 (Apps Script action=setSpotDesc).
// 응답을 못 읽는 방식이라 다시 읽어 확인한다. 확인되면 House 기록을 돌려준다
export async function saveSpotDesc(url, { year, month, subcat, who, desc }) {
  const p = new URLSearchParams({ action: 'setSpotDesc', year: String(year), month: String(month), subcat, who: who || 'with', desc });
  await fetch(`${url}?${p}`, { method: 'GET', mode: 'no-cors' });
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r, 1200 + i * 800));
    try {
      const entries = parseHouse(await readTab(url, 'House'));
      const rows = entries.filter((e) => e.year === year && e.month === month && e.sub === subcat && e.who === (who || 'with'));
      if (rows.some((e) => e.desc === desc) || (!desc && rows.every((e) => !e.desc))) return entries;
    } catch { /* 다시 시도 */ }
  }
  throw new Error('시트에서 확인되지 않았어요');
}
