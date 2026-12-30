// js/calendar-page.js
// --------------------------------------------------
// 캘린더 페이지의 진입점(entry point)
// 실제 렌더링, 상태 관리, 이벤트 로직은 calendar 폴더로 분리하고,
// 여기서는 전체를 조립만 한다.
// --------------------------------------------------

import { TossAds } from "@apps-in-toss/web-framework";
import { calendarState } from "./calendar/cal_state.js";
import { renderCalendar } from "./calendar/cal_renderer.js";
import { renderScheduleList } from "./calendar/scheduleList.js";
import { bindCalendarEvents, handleDateSelect } from "./calendar/cal_handlers.js";
import { loadSchedulesFromApi } from "./calendar/cal_service.js";
import {
  initScheduleModal,
  openAddModal,
  openEditModal,
  handleScheduleDelete,
} from "./calendar/scheduleModal.js";
import { startCalendarTutorial } from "./calendar/tutorial.js";
import { trackBannerImpression } from "./shared/analytics.js";


// 캘린더 페이지에서 사용하는 DOM 요소 모음
const dom = {
  todayButton: document.getElementById("todayButton"),
  prevMonthButton: document.getElementById("prevMonthButton"),
  nextMonthButton: document.getElementById("nextMonthButton"),
  refreshButton: document.getElementById("refreshButton"),
  addScheduleBtn: document.getElementById("addScheduleBtn"),
  monthLabel: document.getElementById("monthLabel"),
  calendarGrid: document.getElementById("calendarGrid"),
  scheduleList: document.getElementById("scheduleList"),
  selectedDateTitle: document.getElementById("selectedDateTitle"),
  selectedDateLabel: document.getElementById("selectedDateLabel"),
};

// 화면 전체 다시 그리기
function renderApp() {
  // 달력 그리기
  renderCalendar(dom, calendarState, (dateKey) => {
    handleDateSelect(dateKey, renderApp);
  });

  // 선택된 날짜의 일정 리스트 그리기 (수정·삭제 콜백 주입)
  renderScheduleList(dom, calendarState.selectedDateKey, calendarState.schedules, {
    onEdit: (schedule) => openEditModal(schedule),
    onDelete: (schedule) => handleScheduleDelete(schedule),
    onAdd: () => openAddModal(calendarState.selectedDateKey),
  });
}


// 서버에서 일정을 다시 불러와 화면만 갱신
export async function refreshCalendar() {
  await loadSchedulesFromApi();
  renderApp();
}

export async function initCalendar() {
  // 빈 상태로 먼저 렌더링해 화면을 즉시 표시
  renderApp();

  // 스켈레톤 로딩 표시
  dom.calendarGrid.classList.add("isLoading");

  // DB와 동기화 후 달력 갱신
  await loadSchedulesFromApi();

  dom.calendarGrid.classList.remove("isLoading");
  renderApp();

  // 버튼 및 클릭 이벤트 연결
  bindCalendarEvents(dom, renderApp);

  // 일정 추가 버튼: 선택된 날짜를 기본값으로 모달 열기
  dom.addScheduleBtn.addEventListener("click", () => {
    openAddModal(calendarState.selectedDateKey);
  });

  // 모달 이벤트 초기화 (renderApp을 콜백으로 주입해 저장 후 화면 갱신)
  initScheduleModal(renderApp);

  // 광고 배너

  // ── 날짜 선택 팝오버 ──────────────────────────────────
  const dpDim = document.getElementById("dpDim");
  const dpPopover = document.getElementById("dpPopover");
  const dpMonthLabelEl = document.getElementById("dpMonthLabel");
  const dpGridEl = document.getElementById("dpGrid");
  let dpYear = 0;
  let dpMonth = 0;

  const MONTH_NAMES = ["1월","2월","3월","4월","5월","6월","7월","8월","9월","10월","11월","12월"];
  const pad = (n) => String(n).padStart(2, "0");

  function renderDpGrid() {
    dpMonthLabelEl.textContent = `${dpYear}년 ${MONTH_NAMES[dpMonth - 1]}`;

    const today = new Date();
    const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    const firstWeekday = new Date(dpYear, dpMonth - 1, 1).getDay();
    const lastDay = new Date(dpYear, dpMonth, 0).getDate();

    dpGridEl.innerHTML = "";

    for (let i = 0; i < firstWeekday; i++) {
      const cell = document.createElement("div");
      cell.className = "dpDay dpEmpty";
      dpGridEl.appendChild(cell);
    }

    for (let d = 1; d <= lastDay; d++) {
      const dateKey = `${dpYear}-${pad(dpMonth)}-${pad(d)}`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dpDay";
      btn.textContent = String(d);
      if (dateKey === todayKey) btn.classList.add("dpToday");
      else if (dateKey === calendarState.selectedDateKey) btn.classList.add("dpSelected");
      btn.addEventListener("click", () => {
        handleDateSelect(dateKey, renderApp);
        closeDp();
      });
      dpGridEl.appendChild(btn);
    }
  }

  function openDp() {
    const parts = calendarState.selectedDateKey.split("-");
    dpYear = parseInt(parts[0], 10);
    dpMonth = parseInt(parts[1], 10);
    const toolbar = document.getElementById("calendarToolbar");
    dpPopover.style.top = `${toolbar.getBoundingClientRect().bottom + 8}px`;
    renderDpGrid();
    dpDim.classList.remove("hidden");
    dpPopover.classList.remove("hidden");
  }

  function closeDp() {
    dpDim.classList.add("hidden");
    dpPopover.classList.add("hidden");
  }

  dom.selectedDateLabel.addEventListener("click", openDp);
  dpDim.addEventListener("click", closeDp);
  document.getElementById("dpPrev").addEventListener("click", () => {
    if (--dpMonth < 1) { dpMonth = 12; dpYear--; }
    renderDpGrid();
  });
  document.getElementById("dpNext").addEventListener("click", () => {
    if (++dpMonth > 12) { dpMonth = 1; dpYear++; }
    renderDpGrid();
  });

  // 채팅 튜토리얼에서 넘어온 경우 캘린더 튜토리얼 시작
  startCalendarTutorial();
  initCalendarAdBanner();
}

function initCalendarAdBanner() {
  if (!TossAds.initialize.isSupported()) return;
  const container = document.getElementById("adBanner");
  TossAds.initialize({
    callbacks: {
      onInitialized: () => {
        TossAds.attachBanner("ait.v2.live.c70c42d2f1e4403e", container, {
          theme: "auto",
          tone: "blackAndWhite",
          variant: "expanded",
          callbacks: {
            onAdImpression: () => trackBannerImpression("calendar"),
            onNoFill: () => { container.style.display = "none"; },
            onAdFailedToRender: () => { container.style.display = "none"; },
          },
        });
      },
      onInitializationFailed: () => { container.style.display = "none"; },
    },
  });
}

