// js/calendar/renderer.js
// --------------------------------------------------
// 달력 그리드 렌더링 전용 파일
// 이 파일은 "화면을 어떻게 그릴지"만 담당한다.
// 상태를 직접 바꾸지 않고, 날짜 선택 시 외부 콜백을 호출한다.
// --------------------------------------------------

import { formatDateKey } from "../shared/date.js";
import { getEventColor } from "../shared/event_color.js";

export function renderCalendar(dom, state, onSelectDate) {
  const {
    currentYear,
    currentMonth,
    selectedDateKey,
    schedules
  } = state;

  // ----------------------------------------
  // 상단 월 표시
  // ----------------------------------------
  dom.monthLabel.textContent =
    `${currentYear}년 ${currentMonth + 1}월`;

  const selectedDateLabel = document.getElementById("selectedDateLabel");
  if (selectedDateLabel && selectedDateKey) {
    const d = new Date(selectedDateKey + "T00:00:00");
    const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
    selectedDateLabel.textContent = `${d.getDate()}일 (${weekdays[d.getDay()]})`;
  }

  // 기존 달력 비우기
  dom.calendarGrid.innerHTML = "";

  // 현재 달의 1일
  const firstDay = new Date(
    currentYear,
    currentMonth,
    1
  );

  // 1일의 요일
  // 0 = 일요일
  const firstDayWeek = firstDay.getDay();

  // 현재 달 마지막 날짜
  const daysInMonth = new Date(
    currentYear,
    currentMonth + 1,
    0
  ).getDate();

  // 이전 달 마지막 날짜
  const prevMonthDays = new Date(
    currentYear,
    currentMonth,
    0
  ).getDate();

  // 6주 고정 달력
  const totalCells = 42;

  const todayKey = formatDateKey(new Date());

  // ----------------------------------------
  // 달력 셀 생성
  // ----------------------------------------
  for (let i = 0; i < totalCells; i++) {
    const cell = document.createElement("div");

    cell.className = "dayCell";

    let displayDay;
    let cellDate;
    let isCurrentMonth = true;

    // ----------------------------------------
    // 이전 달 날짜
    // ----------------------------------------
    if (i < firstDayWeek) {
      displayDay =
        prevMonthDays - firstDayWeek + i + 1;

      cellDate = new Date(
        currentYear,
        currentMonth - 1,
        displayDay
      );

      isCurrentMonth = false;
    }

    // ----------------------------------------
    // 다음 달 날짜
    // ----------------------------------------
    else if (i >= firstDayWeek + daysInMonth) {
      displayDay =
        i - (firstDayWeek + daysInMonth) + 1;

      cellDate = new Date(
        currentYear,
        currentMonth + 1,
        displayDay
      );

      isCurrentMonth = false;
    }

    // ----------------------------------------
    // 현재 달 날짜
    // ----------------------------------------
    else {
      displayDay = i - firstDayWeek + 1;

      cellDate = new Date(
        currentYear,
        currentMonth,
        displayDay
      );
    }

    // 날짜 키 생성
    const dateKey = formatDateKey(cellDate);

    // 이전/다음 달 흐리게 처리
    if (!isCurrentMonth) {
      cell.classList.add("muted");
    }

    // 선택된 날짜 강조
    if (dateKey === selectedDateKey) {
      cell.classList.add("selected");
    }

    // ----------------------------------------
    // 날짜 숫자
    // ----------------------------------------
    const dayNumber = document.createElement("div");

    dayNumber.className = "dayNumber";
    dayNumber.textContent = displayDay;

    if (dateKey === todayKey) {
      dayNumber.classList.add("today");
    }

    // ----------------------------------------
    // 일정 표시 영역
    // ----------------------------------------
    const dayEvents = document.createElement("div");

    dayEvents.className = "dayEvents";

    // 해당 날짜 일정 가져오기 (startAt 기준 오름차순 정렬)
    const daySchedule = (schedules[dateKey] || [])
      .slice()
      .sort((a, b) => (a.startAt > b.startAt ? 1 : -1));

    const MAX_VISIBLE = 2;
    const visible = daySchedule.slice(0, MAX_VISIBLE);
    const overflow = daySchedule.length - MAX_VISIBLE;

    visible.forEach((s) => {
      const dot = document.createElement("div");
      dot.className = "eventDot";
      dot.textContent = s.title || "일정";
      dot.style.background = getEventColor(s.id);
      dayEvents.appendChild(dot);
    });

    if (overflow > 0) {
      const more = document.createElement("div");
      more.className = "eventMore";
      more.textContent = `+${overflow}개`;
      dayEvents.appendChild(more);
    }

    // ----------------------------------------
    // 셀 조립
    // ----------------------------------------
    cell.appendChild(dayNumber);
    cell.appendChild(dayEvents);

    // 날짜 클릭 이벤트
    cell.addEventListener("click", () => {
      onSelectDate(dateKey);
    });

    // 달력에 셀 추가
    dom.calendarGrid.appendChild(cell);
  }
}