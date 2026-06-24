// js/calendar/handlers.js
// --------------------------------------------------
// 캘린더 페이지의 사용자 이벤트를 처리하는 파일
// - 뒤로가기
// - 오늘
// - 이전 달 / 다음 달
// - 새로고침
// - 날짜 선택
// --------------------------------------------------

import {
  calendarState,
  resetToToday,
  setMonth,
  setSelectedDateKey
} from "./cal_state.js";

import { loadSchedulesFromApi } from "./cal_service.js";

// 상단 버튼과 새로고침 버튼 이벤트 연결
export function bindCalendarEvents(dom, renderApp) {
  // 탭 바 — 채팅으로 이동
  document.getElementById("tabChat")?.addEventListener("click", () => {
    window.location.href = "./index.html";
  });

  // 오늘 날짜로 이동
  dom.todayButton.addEventListener("click", () => {
    resetToToday();
    renderApp();
    document.getElementById("schedulePanel")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // 이전 달 보기
  dom.prevMonthButton.addEventListener("click", () => {
    let { currentYear, currentMonth } = calendarState;

    currentMonth -= 1;

    if (currentMonth < 0) {
      currentMonth = 11;
      currentYear -= 1;
    }

    setMonth(currentYear, currentMonth);
    renderApp();
  });

  // 다음 달 보기
  dom.nextMonthButton.addEventListener("click", () => {
    let { currentYear, currentMonth } = calendarState;

    currentMonth += 1;

    if (currentMonth > 11) {
      currentMonth = 0;
      currentYear += 1;
    }

    setMonth(currentYear, currentMonth);
    renderApp();
  });

  // 일정 새로고침
  dom.refreshButton.addEventListener("click", async () => {
    await loadSchedulesFromApi();
    renderApp();
  });
}

// 날짜 클릭 시 선택 날짜 변경 + 필요 시 달 이동 + 일정 패널로 스크롤
export function handleDateSelect(dateKey, renderApp) {
  const [year, month] = dateKey.split("-").map(Number);

  if (year !== calendarState.currentYear || month - 1 !== calendarState.currentMonth) {
    setMonth(year, month - 1);
  }

  setSelectedDateKey(dateKey);
  renderApp();
  document.getElementById("schedulePanel")?.scrollIntoView({ behavior: "smooth", block: "start" });
}