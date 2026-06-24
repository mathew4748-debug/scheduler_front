// js/calendar/state.js
// --------------------------------------------------
// 캘린더 페이지 상태 관리 파일
// 현재 보고 있는 연/월, 선택된 날짜, 일정 데이터 등을 보관한다.
// --------------------------------------------------

import { formatDateKey } from "../shared/date.js";

// 오늘 날짜 기준으로 초기 상태를 만든다.
const today = new Date();

export const calendarState = {
  today,
  currentYear: today.getFullYear(),
  currentMonth: today.getMonth(),
  selectedDateKey: formatDateKey(today),

  // 초기값은 빈 객체, 페이지 진입 시 API로 채워진다
  schedules: {}
}


// 오늘 날짜 기준으로 상태를 초기화
export function resetToToday() {
  calendarState.currentYear = calendarState.today.getFullYear();
  calendarState.currentMonth = calendarState.today.getMonth();
  calendarState.selectedDateKey = formatDateKey(calendarState.today);
}

// 선택한 날짜 키 변경
export function setSelectedDateKey(dateKey) {
  calendarState.selectedDateKey = dateKey;
}

// 현재 보고 있는 달 변경
export function setMonth(year, month) {
  calendarState.currentYear = year;
  calendarState.currentMonth = month;
}

// 일정 전체 교체
export function setSchedules(newSchedules) {
  calendarState.schedules = newSchedules;
}