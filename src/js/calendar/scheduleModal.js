// js/calendar/scheduleModal.js
// --------------------------------------------------
// 사용자 직접 일정 추가/수정/삭제 모달 처리 모듈
// - 일정 추가/수정 폼 모달 (24시간 커스텀 시간 피커 사용)
// - 기존 일정과 시간 충돌 시 대체 확인 모달
// - 일정 삭제 확인 모달
// --------------------------------------------------

import { calendarState } from "./cal_state.js";
import { showToast } from "../shared/toast.js";
import {
  createScheduleDirectly,
  updateScheduleDirectly,
  deleteScheduleDirectly,
  refreshSchedules
} from "./cal_service.js";
import {
  getEventColor,
  setEventColor,
  getPaletteColors,
} from "../shared/event_color.js";
import { trackScheduleAdded } from "../shared/analytics.js";

// 현재 수정 중인 일정 객체 (추가 모드일 때는 null)
let currentEditingSchedule = null;

// 충돌 해결 Promise의 resolve 함수
let pendingConflictResolve = null;

// 삭제 확인 Promise의 resolve 함수
let pendingDeleteResolve = null;

// renderApp 콜백 (initScheduleModal에서 주입)
let appRenderCallback = null;

// 색상 피커에서 현재 선택된 색상
let selectedCalColor = null;

// --------------------------------------------------
// DOM 요소 참조
// --------------------------------------------------
const formDim = document.getElementById("formDim");
const formOverlay = document.getElementById("scheduleFormOverlay");
const conflictDim = document.getElementById("conflictDim");
const conflictOverlay = document.getElementById("conflictOverlay");
const deleteDim = document.getElementById("deleteDim");
const deleteConfirmOverlay = document.getElementById("deleteConfirmOverlay");

const modalTitleEl = document.getElementById("modalTitle");
const scheduleForm = document.getElementById("scheduleForm");
const formTitleInput = document.getElementById("formTitle");
const formContentInput = document.getElementById("formContent");
const formErrorMsg = document.getElementById("formError");
const formSubmitBtn = document.getElementById("formSubmitBtn");

// 커스텀 시간 피커 - 날짜/시/분 각각 분리된 입력
const formStartDateInput = document.getElementById("formStartDate");
const formStartHourSelect = document.getElementById("formStartHour");
const formStartMinuteSelect = document.getElementById("formStartMinute");
const formEndDateInput = document.getElementById("formEndDate");
const formEndHourSelect = document.getElementById("formEndHour");
const formEndMinuteSelect = document.getElementById("formEndMinute");

const conflictMessageEl = document.getElementById("conflictMessage");
const deleteTargetNameEl = document.getElementById("deleteTargetName");

// 색상 피커 컨테이너
const calColorPicker = document.getElementById("calColorPicker");

// --------------------------------------------------
// 커스텀 시간 피커 옵션 초기화
// 시 00~23, 분 00/30 (30분 단위) 옵션 생성
// --------------------------------------------------
function initTimePickerOptions() {
  const hourSelects = [formStartHourSelect, formEndHourSelect];
  const minuteSelects = [formStartMinuteSelect, formEndMinuteSelect];

  hourSelects.forEach((sel) => {
    sel.innerHTML = "";
    for (let h = 0; h <= 23; h++) {
      const opt = document.createElement("option");
      opt.value = String(h).padStart(2, "0");
      opt.textContent = String(h).padStart(2, "0") + "시";
      sel.appendChild(opt);
    }
  });

  minuteSelects.forEach((sel) => {
    sel.innerHTML = "";
    for (let m = 0; m < 60; m += 30) {
      const opt = document.createElement("option");
      opt.value = String(m).padStart(2, "0");
      opt.textContent = String(m).padStart(2, "0") + "분";
      sel.appendChild(opt);
    }
  });
}

// --------------------------------------------------
// 색상 피커 초기화
// scheduleId가 있으면 저장된 색상을, 없으면 팔레트 첫 번째 색상을 기본 선택
// --------------------------------------------------
function initColorPicker(scheduleId) {
  const palette = getPaletteColors();
  const currentColor = scheduleId != null ? getEventColor(scheduleId) : palette[0].hex;
  selectedCalColor = currentColor;

  calColorPicker.innerHTML = "";
  palette.forEach(({ hex, label }) => {
    const swatch = document.createElement("button");
    swatch.type = "button";
    swatch.className = "colorSwatch" + (hex === currentColor ? " selected" : "");
    swatch.style.background = hex;
    swatch.setAttribute("aria-label", label);
    swatch.addEventListener("click", () => {
      selectedCalColor = hex;
      calColorPicker.querySelectorAll(".colorSwatch").forEach(s => s.classList.remove("selected"));
      swatch.classList.add("selected");
    });
    calColorPicker.appendChild(swatch);
  });
}

// --------------------------------------------------
// 커스텀 피커 값 읽기/쓰기 유틸
// --------------------------------------------------

// 날짜 input + 시/분 select 값을 조합해 API 형식 datetime 반환
function buildApiDateTime(dateInput, hourSel, minuteSel) {
  const date = dateInput.value;
  const hour = hourSel.value;
  const minute = minuteSel.value;
  if (!date || !hour || !minute) return null;
  return `${date}T${hour}:${minute}:00`;
}

// ISO datetime을 날짜/시/분 각 입력에 분배해서 설정
// 분은 30분 단위로 반올림(0~29 → 00, 30~59 → 30), 공백 구분자도 처리
function applyDateTimeToPicker(isoDateTime, dateInput, hourSel, minuteSel) {
  if (!isoDateTime) return;
  const normalized = isoDateTime.replace(" ", "T");
  const [datePart, timePart = ""] = normalized.split("T");
  const [rawHour = "09", rawMinute = "00"] = timePart.split(":");

  dateInput.value = datePart;
  hourSel.value = rawHour.padStart(2, "0");

  const minuteNum = parseInt(rawMinute, 10) || 0;
  const rounded = minuteNum >= 30 ? 30 : 0;
  minuteSel.value = String(rounded).padStart(2, "0");
}

// --------------------------------------------------
// 시간 표시 유틸 (충돌 메시지용)
// --------------------------------------------------
function formatTimeKorean(isoDateTime) {
  const timePart = (isoDateTime || "").split("T")[1] || "";
  const [hour, minute] = timePart.split(":");
  return `${hour || "?"}시 ${minute || "?"}분`;
}

// --------------------------------------------------
// 충돌 검사: 입력 시간과 겹치는 기존 일정 목록 반환
// excludeId: 수정 모드일 때 본인 일정은 제외
// --------------------------------------------------
function findConflictingSchedules(startAt, endAt, excludeId = null) {
  const dateKey = startAt.split("T")[0];
  const daySchedules = calendarState.schedules[dateKey] || [];
  const newStart = new Date(startAt);
  const newEnd = new Date(endAt);

  return daySchedules.filter((item) => {
    if (excludeId !== null && item.id === excludeId) return false;
    if (!item.startAt || !item.endAt) return false;

    const existStart = new Date(item.startAt);
    const existEnd = new Date(item.endAt);

    // 양 끝이 맞닿는 것은 충돌 아님
    return newStart < existEnd && newEnd > existStart;
  });
}

// --------------------------------------------------
// 충돌 확인 다이얼로그 (Promise로 대체 여부 반환)
// --------------------------------------------------
function showConflictDialog(conflictingSchedules) {
  const first = conflictingSchedules[0];
  const timeStr = formatTimeKorean(first.startAt);
  const countSuffix =
    conflictingSchedules.length > 1
      ? ` 외 ${conflictingSchedules.length - 1}개`
      : "";

  conflictMessageEl.textContent =
    `${timeStr}에 이미 "${first.title}"${countSuffix} 일정이 있어요. 이 일정을 대체 하시겠어요?`;

  conflictDim.classList.remove("hidden");
  conflictOverlay.classList.remove("hidden");

  return new Promise((resolve) => {
    pendingConflictResolve = resolve;
  });
}

// --------------------------------------------------
// 삭제 확인 다이얼로그 (Promise 반환)
// --------------------------------------------------
function showDeleteConfirmDialog(schedule) {
  deleteTargetNameEl.textContent = schedule.title;
  deleteDim.classList.remove("hidden");
  deleteConfirmOverlay.classList.remove("hidden");

  return new Promise((resolve) => {
    pendingDeleteResolve = resolve;
  });
}

// --------------------------------------------------
// 폼 모달 열기/닫기
// --------------------------------------------------

// 추가 모드로 모달 열기 - 선택된 날짜를 기본값으로 채움
export function openAddModal(selectedDateKey) {
  currentEditingSchedule = null;
  modalTitleEl.textContent = "새 일정 만들기";
  scheduleForm.reset();
  hideFormError();
  formSubmitBtn.textContent = "만들기";

  // 선택된 날짜 기본값: 09:00 ~ 10:00
  const dateKey = selectedDateKey || "";
  applyDateTimeToPicker(`${dateKey}T09:00:00`, formStartDateInput, formStartHourSelect, formStartMinuteSelect);
  applyDateTimeToPicker(`${dateKey}T10:00:00`, formEndDateInput, formEndHourSelect, formEndMinuteSelect);

  // ID 없으므로 팔레트 첫 번째 색상을 기본으로 선택
  initColorPicker(null);

  formDim.classList.remove("hidden");
  formOverlay.classList.remove("hidden");
}

// 수정 모드로 모달 열기 - 기존 일정 정보를 폼에 채움
export function openEditModal(schedule) {
  currentEditingSchedule = schedule;
  modalTitleEl.textContent = "일정 수정";
  scheduleForm.reset();
  hideFormError();
  formSubmitBtn.textContent = "수정하기";

  formTitleInput.value = schedule.title || "";
  formContentInput.value = schedule.content || "";
  applyDateTimeToPicker(schedule.startAt, formStartDateInput, formStartHourSelect, formStartMinuteSelect);
  applyDateTimeToPicker(schedule.endAt, formEndDateInput, formEndHourSelect, formEndMinuteSelect);

  // 기존 일정의 저장된 색상을 선택 상태로 표시
  initColorPicker(schedule.id);

  formDim.classList.remove("hidden");
  formOverlay.classList.remove("hidden");
}

function closeFormModal() {
  formOverlay.classList.add("hidden");
  formDim.classList.add("hidden");
}

function showFormError(message) {
  formErrorMsg.textContent = message;
  formErrorMsg.classList.remove("hidden");
}

function hideFormError() {
  formErrorMsg.classList.add("hidden");
}

// --------------------------------------------------
// 폼 제출 처리 (추가 또는 수정)
// --------------------------------------------------
async function handleFormSubmit(e) {
  e.preventDefault();
  hideFormError();

  const title = formTitleInput.value.trim();
  const content = formContentInput.value.trim();

  // 커스텀 피커에서 날짜+시+분 조합
  const startAt = buildApiDateTime(formStartDateInput, formStartHourSelect, formStartMinuteSelect);
  const endAt = buildApiDateTime(formEndDateInput, formEndHourSelect, formEndMinuteSelect);

  // 프론트엔드 유효성 검사
  if (!title) {
    showFormError("제목을 입력해 주세요.");
    formTitleInput.focus();
    return;
  }
  if (!startAt || !endAt) {
    showFormError("시작 시간과 종료 시간을 모두 입력해 주세요.");
    return;
  }

  // 종료 시간은 시작 시간보다 최소 30분 이후
  const diffMs = new Date(endAt) - new Date(startAt);
  if (diffMs < 30 * 60 * 1000) {
    showFormError("종료 시간은 시작 시간보다 최소 30분 이후여야 해요.");
    return;
  }

  const excludeId = currentEditingSchedule ? currentEditingSchedule.id : null;
  const payload = { title, content: content || null, startAt, endAt };

  formSubmitBtn.disabled = true;
  formSubmitBtn.textContent = "저장 중...";

  try {
    // ① 제출 직전 서버 최신 상태로 동기화 → 충돌 검사를 신선한 데이터로 실행
    await refreshSchedules();

    // ② 충돌 검사
    const conflictingList = findConflictingSchedules(startAt, endAt, excludeId);

    if (conflictingList.length > 0) {
      const shouldReplace = await showConflictDialog(conflictingList);
      if (!shouldReplace) return; // 유지하기 선택 → 취소

      // 충돌 일정 모두 삭제
      await Promise.all(
        conflictingList.map((item) => deleteScheduleDirectly(item.id))
      );
    }

    // ③ API 호출 및 색상 저장
    if (currentEditingSchedule) {
      await updateScheduleDirectly(currentEditingSchedule.id, payload);
      if (selectedCalColor) setEventColor(currentEditingSchedule.id, selectedCalColor);
    } else {
      const created = await createScheduleDirectly(payload);
      trackScheduleAdded("manual");
      if (selectedCalColor && created?.id != null) setEventColor(created.id, selectedCalColor);
    }

    // ④ 성공: 모달 닫고 최신 일정으로 갱신
    closeFormModal();
    await refreshSchedules();
    appRenderCallback();

  } catch (err) {
    if (err.message === "409") {
      // 삭제 후에도 409가 온다면 서버에 숨겨진 충돌이 더 있는 것
      // → 재동기화 후 충돌 일정을 다시 찾아 사용자에게 알림
      await refreshSchedules();
      const remainingConflicts = findConflictingSchedules(startAt, endAt, excludeId);

      if (remainingConflicts.length > 0) {
        // 남은 충돌을 다시 보여주고 대체 여부 재확인
        const shouldReplace = await showConflictDialog(remainingConflicts);
        if (shouldReplace) {
          await Promise.all(remainingConflicts.map((item) => deleteScheduleDirectly(item.id)));
          // 충돌 제거 후 재시도
          try {
            if (currentEditingSchedule) {
              await updateScheduleDirectly(currentEditingSchedule.id, payload);
              if (selectedCalColor) setEventColor(currentEditingSchedule.id, selectedCalColor);
            } else {
              const created = await createScheduleDirectly(payload);
              trackScheduleAdded("manual");
              if (selectedCalColor && created?.id != null) setEventColor(created.id, selectedCalColor);
            }
            closeFormModal();
            await refreshSchedules();
            appRenderCallback();
          } catch (retryErr) {
            showFormError("일정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
            await refreshSchedules();
          }
        }
      } else {
        showFormError("서버에서 시간 충돌이 발생했어요. 잠시 후 다시 시도해 주세요.");
        await refreshSchedules();
      }
    } else {
      showFormError(err.message || "일정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
      await refreshSchedules();
    }
  } finally {
    formSubmitBtn.disabled = false;
    formSubmitBtn.textContent = currentEditingSchedule ? "수정하기" : "만들기";
  }
}

// --------------------------------------------------
// 일정 삭제 처리 (scheduleList 삭제 버튼 클릭 시 호출)
// --------------------------------------------------
export async function handleScheduleDelete(schedule) {
  const confirmed = await showDeleteConfirmDialog(schedule);
  if (!confirmed) return;

  try {
    await deleteScheduleDirectly(schedule.id);
    await refreshSchedules();
    appRenderCallback();
  } catch (err) {
    console.error("일정 삭제 실패:", err);
    showToast("일정 삭제 중 오류가 발생했어요. 잠시 후 다시 시도해주세요.");
  }
}

// --------------------------------------------------
// 모달 이벤트 초기화 (calendar-page.js에서 한 번만 호출)
// --------------------------------------------------
export function initScheduleModal(renderApp) {
  appRenderCallback = renderApp;

  // 시 00~23, 분 00~55 옵션 생성
  initTimePickerOptions();

  // 폼 모달 닫기
  document.getElementById("modalCloseBtn").addEventListener("click", closeFormModal);
  document.getElementById("formCancelBtn").addEventListener("click", closeFormModal);

  // 딤 클릭 시 키보드 숨기고 폼 닫기
  formDim.addEventListener("click", () => {
    document.activeElement?.blur();
    closeFormModal();
  });

  // 오버레이 바깥 클릭 시 닫기
  formOverlay.addEventListener("click", (e) => {
    if (e.target === formOverlay) closeFormModal();
  });

  // 충돌 다이얼로그 - 유지하기 버튼
  document.getElementById("conflictKeepBtn").addEventListener("click", () => {
    conflictDim.classList.add("hidden");
    conflictOverlay.classList.add("hidden");
    if (pendingConflictResolve) pendingConflictResolve(false);
    pendingConflictResolve = null;
  });

  // 충돌 다이얼로그 - 대체하기 버튼
  document.getElementById("conflictReplaceBtn").addEventListener("click", () => {
    conflictDim.classList.add("hidden");
    conflictOverlay.classList.add("hidden");
    if (pendingConflictResolve) pendingConflictResolve(true);
    pendingConflictResolve = null;
  });

  // 삭제 확인 다이얼로그 - 취소 버튼
  document.getElementById("deleteCancelBtn").addEventListener("click", () => {
    deleteDim.classList.add("hidden");
    deleteConfirmOverlay.classList.add("hidden");
    if (pendingDeleteResolve) pendingDeleteResolve(false);
    pendingDeleteResolve = null;
  });

  // 삭제 확인 다이얼로그 - 삭제 버튼
  document.getElementById("deleteConfirmBtn").addEventListener("click", () => {
    deleteDim.classList.add("hidden");
    deleteConfirmOverlay.classList.add("hidden");
    if (pendingDeleteResolve) pendingDeleteResolve(true);
    pendingDeleteResolve = null;
  });

  // 폼 제출 이벤트
  scheduleForm.addEventListener("submit", handleFormSubmit);
}
