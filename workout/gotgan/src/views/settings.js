// 설정 (한 단계 아래 화면): 시트 연결, 기존 곳간 바로가기, 계산 방법
import { esc } from '../fmt.js';

export function renderSettings(state) {
  const s = state.sync;
  return `
    <section class="card"><h2>구글 시트 연결</h2>
      <p class="muted" style="margin:4px 0 14px">기존 곳간과 같은 시트(Apps Script 웹 앱)를 읽어요. 시트 구조는 바꾸지 않고, 꺼내 쓴 돈 사유와 한 줄 메모만 Memos 탭에 저장해요.</p>
      <form id="url-form" class="field"><label for="sheet-url">웹 앱 주소</label>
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
        <li><b>넣은 돈</b><small>시트의 납입 합계. 월 목표 달성은 정기 납입 기준 (시트 Settings의 monthGoal)</small></li>
        <li><b>꺼내 쓴 돈</b><small>저축 통장 잔액이 넣은 만큼 늘지 않은 차이 (넣은 돈 − 잔액 변화). 여행 통장은 계획된 지출로 따로 봐요</small></li>
        <li><b>실제 모은 돈</b><small>넣은 돈 − 꺼내 쓴 돈. 투자 손익은 빼고 봐요</small></li>
        <li><b>투자 손익</b><small>주식·연금 잔액 변화 − 넣은 돈 (투자 계좌에서는 꺼내 쓰지 않는다고 봐요)</small></li>
        <li><b>쓸 수 있는 돈 / 묶인 돈</b><small>현금·주식 / 연금(ISA·IRP·퇴직연금)·주택 지불금</small></li>
        <li><b>올해 페이스</b><small>올해 실제 모은 돈의 월평균으로 연말까지 이어간다고 보고, 목표를 넘는 달을 예상해요</small></li>
        <li><b>첫 달·입력 전 계좌</b><small>지난달 잔액이 없으면 비교할 수 없어 넣은 돈만 세요</small></li>
      </ul>
    </section>
    <p class="foot">바다네 곳간 v2 · 기록은 이 휴대폰과 구글 시트에만 있어요</p>`;
}
