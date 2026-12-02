// 설정 (한 단계 아래 화면): 시트 연결, 기존 곳간 바로가기, 계산 방법
import { esc } from '../fmt.js';

// 시트 Settings 탭에 넣을 값 (비어 있으면 그 카드만 숨는다)
const KEYS = [
  ['monthGoal', '월 목표 (정기 납입)', '원'], ['yearGoal', '연 목표', '원'],
  ['longGoal', '장기 목표 순자산', '원'], ['longGoalDate', '장기 목표 기한', 'YYYY-MM'],
  ['monthlyIncome', '월 수입 (아직 화면에 안 써요)', '원'], ['monthlyFixed', '필수 고정지출 (비상금 몇 개월)', '원'],
  ['bonusYear', '성과급 실수령 (페이스 예상)', '원'], ['bonusMonth', '성과급 받는 달', '1~12'],
  ['emergencyGoal', '비상금 목표', '원'], ['targetStockRatio', '목표 비율: 주식', '%'], ['targetSaveRatio', '목표 비율: 현금', '%'], ['targetPensionRatio', '목표 비율: 연금', '%'],
  ['isaLimitYear', 'ISA 연 한도', '원'], ['irpTaxLimit', 'IRP 세액공제 한도', '원'],
  ['noUpdateWho', 'AI 요약: 평가액 업데이트 안 하는 사람', '이름, 쉼표로'], ['aiNote', 'AI 요약에 붙일 메모', '글'],
];
function keysCard(state) {
  const s = state.model?.settings || {};
  return `<section class="card"><h2>시트 설정값</h2><p class="muted" style="margin:4px 0 10px">시트 Settings 탭의 키 / 값. 비어 있으면 그 카드만 숨겨요</p>
    <ul class="rows">${KEYS.map(([k, name, ex]) => { const v = Array.isArray(s[k]) ? s[k].join(', ') : s[k]; const empty = v == null || v === ''; return `<li><span class="name">${name}<small>${k} · ${ex}</small></span><span class="amt ${empty ? 'muted' : ''}">${empty ? '비어 있음' : esc(String(v))}</span></li>`; }).join('')}</ul></section>`;
}

export function renderSettings(state) {
  const s = state.sync;
  return `
    <section class="card"><h2>구글 시트 연결</h2>
      <p class="muted" style="margin:4px 0 14px">기존 곳간과 같은 시트(Apps Script 웹 앱)를 읽어요. 시트 구조는 바꾸지 않고, 꺼내 쓴 돈 사유와 한 줄 메모만 Memos 탭에 저장해요.</p>
      ${state.url ? '' : '<button class="more primary" style="margin:0 0 14px" data-action="paste-url">📋 복사한 연결 링크로 연결하기</button><p class="muted" style="margin:-6px 0 14px">홈 화면에 추가한 앱은 사파리와 따로 저장돼서, 앱 안에서 한 번 연결해야 해요. 연결 링크(…#wh=…)를 복사한 뒤 눌러 주세요</p>'}
      <form id="url-form" class="field"><label for="sheet-url">웹 앱 주소 또는 연결 링크</label>
        <div class="input-row"><input id="sheet-url" name="url" value="${esc(state.url)}" placeholder="https://script.google.com/macros/s/…/exec" inputmode="url" autocomplete="off">
        <button class="btn">${state.url ? '저장' : '연결'}</button></div></form>
      <p class="save-state full ${s.error ? 'err' : s.loadedAt ? 'ok' : ''}">${s.error ? `불러오기 실패: ${esc(s.error)}` : s.loadedAt ? `시트에서 불러옴 ${s.loadedAt}` : state.url ? '' : '연결 전이라 예시 데이터를 보여주고 있어요'}</p>
      <div class="links">
        <button class="row-btn" data-action="reload">↻ 지금 다시 불러오기</button>
        ${state.oldUrl ? `<a class="row-btn" href="${esc(state.oldUrl)}" target="_blank" rel="noopener">✍️ 기록 입력은 기존 곳간에서 ↗</a>` : ''}
        ${state.url ? '<button class="row-btn danger" data-action="disconnect">연결 끊기 (이 기기에서만)</button>' : ''}
      </div>
    </section>
    <section class="card"><h2 style="margin-bottom:8px">이렇게 계산해요</h2>
      <ul class="rows defs">
        <li><b>모은 돈</b><small>시트의 납입 합계 (여행 통장·옮긴 돈 제외)</small></li>
        <li><b>쓴 돈</b><small>House 탭 '쓴 돈' 열에 적었으면 그 값. 비어 있으면 저축 통장 잔액이 넣은 만큼 늘지 않은 차이. 시트에 음수 납입(스팟성, 스팟 설명 = 사유)으로 적은 출금도 여기에 들어가요. 주식·연금은 음수 납입만 쓴 돈이에요</small></li>
        <li><b>투자 수익</b><small>주식·연금 평가 변화와 이자 (총 모은 돈 − 모은 돈 + 쓴 돈)</small></li>
        <li><b>총 모은 돈</b><small>순자산이 늘어난 만큼 − 옮긴 돈 = 모은 돈 + 투자 수익 − 쓴 돈</small></li>
        <li><b>옮긴 돈</b><small>시트 구분이 '이동'인 줄 (퇴직금 전환, 매도 후 다시 저축). 순자산에는 들어가지만 모은 돈·쓴 돈·투자 수익에서는 빼요</small></li>
        <li><b>순자산</b><small>가용 자산 + 장기 자산. 집 시세 대신 주택 지불금(첫 납입 + 갚은 원금)만 넣고, 대출은 따로 빼지 않아요</small></li>
        <li><b>가용 자산 / 장기 자산</b><small>현금·비상금·주식 / ISA·IRP·퇴직연금·주택 지불금</small></li>
        <li><b>따로 보는 통장</b><small>이름에 '여행'이 들어간 통장은 쓰려고 모으는 돈이라 모은 돈·순자산·목표에서 빼요</small></li>
        <li><b>올해 페이스</b><small>올해 총 모은 돈에서 스팟 납입(성과급 등)을 뺀 월평균으로 연말까지 잇고, 아직 안 받은 성과급(bonusYear·bonusMonth)을 더해 목표를 넘는 달을 예상해요</small></li>
        <li><b>장기 목표 페이스</b><small>최근 1년 한 달 평균 저축(모은 돈 − 쓴 돈)으로 이어 가요. 투자 수익은 섞지 않고, 기한 안에 닿으려면 금융자산(주택 지불금 제외)이 연 몇 % 불어나야 하는지 따로 보여줘요. 비율·수익률에서 ISA는 주식으로 봐요</small></li>
        <li><b>비상금 몇 개월</b><small>비상금 ÷ 필수 고정지출(monthlyFixed)</small></li>
        <li><b>첫 달·입력 전 계좌</b><small>지난달 잔액이 없으면 비교할 수 없어 모은 돈만 세요</small></li>
      </ul>
    </section>
    ${keysCard(state)}
    <p class="foot">바다네 곳간 v2 · 기록은 이 휴대폰과 구글 시트에만 있어요</p>`;
}
