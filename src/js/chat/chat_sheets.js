// js/chat/chat_sheets.js
// 채팅 페이지 바텀시트 — 렌더링·이벤트 처리
// handleBackendResult는 initSheets(onResult)로 주입받아 순환 참조 방지

import { sendDecisionToBackend, deleteSchedule, sendTimeToBackend } from "./chat_service.js";
import { initTimePickerOptions, buildApiDateTime } from "../shared/time_format.js";
import { getEventColor, setEventColor, getPaletteColors } from "../shared/event_color.js";
import { showToast } from "../shared/toast.js";
import { addMessage } from "./chat_renderer.js";
import { onScheduleRegistered } from "../shared/interstitial_ad.js";
import {
  pendingDecision, setPendingDecision,
  setLastChoiceAction,
  setConfirmShownEarly,
} from "./chat_state.js";

// 시트별 dom 참조 (각 시트 open 시 저장, 응답 후 채팅 업데이트에 사용)
let savedDom = null;
let savedDomConflict = null;
let savedDomRecommend = null;
let savedDomTime = null;
let currentTimeStatus = null;

// YES → status 2/3 플로우: 확인 시트 닫은 후 표시할 충돌 시트 데이터
let pendingConflictData = null;

// 확인 시트에서 선택한 색상과 대상 일정
let selectedConfirmColor = null;
let pendingConfirmSchedule = null;

// handleBackendResult 콜백 (initSheets에서 주입)
let _onResult = null;

export function setPendingConflictData(data) { pendingConflictData = data; }

// --------------------------------------------------
// 공통 유틸
// --------------------------------------------------

export function hideSheet(dim, sheet) {
  dim.classList.add("hidden");
  sheet.classList.add("hidden");
}

// --------------------------------------------------
// 확인 시트 (일정 추가/대체/재설정 완료 후 색상 선택)
// --------------------------------------------------

export function showConfirmSheet(schedule, title) {
  pendingConfirmSchedule = schedule;
  document.getElementById("chatConfirmTitle").textContent = title ?? "일정이 추가됐어요";

  const confirmInfo = document.getElementById("chatConfirmInfo");
  confirmInfo.innerHTML = "";
  const titleEl = document.createElement("div");
  titleEl.className = "confirmTitle";
  titleEl.textContent = "새 일정 · " + (schedule.title || "제목 없음");
  const timeEl = document.createElement("div");
  timeEl.className = "confirmTime";
  const datePrefix = schedule.startAt
    ? (() => {
        const d = new Date(schedule.startAt.slice(0, 10) + "T00:00:00");
        return `${d.getMonth() + 1}월 ${d.getDate()}일 `;
      })()
    : "";
  timeEl.textContent = datePrefix + (schedule.time || "");
  confirmInfo.appendChild(titleEl);
  confirmInfo.appendChild(timeEl);

  const palette = getPaletteColors();
  const currentColor = getEventColor(schedule.id);
  selectedConfirmColor = currentColor;

  const colorPicker = document.getElementById("chatColorPicker");
  colorPicker.innerHTML = "";
  palette.forEach(({ hex, label }) => {
    const swatch = document.createElement("button");
    swatch.type = "button";
    swatch.className = "colorSwatch" + (hex === currentColor ? " selected" : "");
    swatch.style.background = hex;
    swatch.setAttribute("aria-label", label);
    swatch.addEventListener("click", () => {
      selectedConfirmColor = hex;
      colorPicker.querySelectorAll(".colorSwatch").forEach(s => s.classList.remove("selected"));
      swatch.classList.add("selected");
    });
    colorPicker.appendChild(swatch);
  });

  document.getElementById("chatConfirmDim").classList.remove("hidden");
  document.getElementById("chatConfirmSheet").classList.remove("hidden");
}

// --------------------------------------------------
// 대체 시트 (status 1: 새/기존 일정 충돌 → 대체 여부)
// --------------------------------------------------

export function showReplaceSheet(dom, message) {
  savedDom = dom;
  document.getElementById("chatReplaceDesc").textContent = message || "일정이 겹쳐요.";
  document.getElementById("chatReplaceDim").classList.remove("hidden");
  document.getElementById("chatReplaceSheet").classList.remove("hidden");
}

async function handleReplaceChoice(action) {
  if (!pendingDecision || !savedDom) return;
  const dom = savedDom;
  savedDom = null;

  hideSheet(
    document.getElementById("chatReplaceDim"),
    document.getElementById("chatReplaceSheet"),
  );
  setLastChoiceAction(action);

  addMessage(dom, action === "YES" ? "기존 일정을 대체할게요" : "기존 일정을 유지할게요", "user");

  try {
    const result = await sendDecisionToBackend(pendingDecision.sessionId, action);
    setPendingDecision(null);
    _onResult(dom, result);
  } catch (error) {
    addMessage(dom, "선택 처리 중 오류가 발생했어요. 다시 시도해 주세요.", "bot");
    console.error(error);
  }
}

// --------------------------------------------------
// 충돌 시트 (status 2: 기존 삭제/재설정 / status 3: 새 취소/재설정)
// --------------------------------------------------

export function showConflictSheet(dom, status, message) {
  // dom이 null인 경우(pendingConflictData 플로우)는 기존 savedDomConflict 유지
  if (dom) savedDomConflict = dom;

  document.getElementById("chatConflictTitle").textContent =
    status === 2 ? "기존 일정을 어떻게 할까요?" : "새 일정을 어떻게 할까요?";
  document.getElementById("chatConflictPrimaryBtn").textContent =
    status === 2 ? "기존 일정 삭제하기" : "새 일정 취소";
  document.getElementById("chatConflictSecondaryBtn").textContent =
    status === 2 ? "다른 시간으로 재설정하기" : "다른 시간으로 재설정";
  document.getElementById("chatConflictSheet").dataset.status = String(status);
  document.getElementById("chatConflictDesc").textContent = message || "";

  document.getElementById("chatConflictDim").classList.remove("hidden");
  document.getElementById("chatConflictSheet").classList.remove("hidden");
}

const CONFLICT_USER_LABELS = {
  DELETE:     "기존 일정을 삭제할게요",
  CANCEL:     "새 일정을 취소할게요",
  RESCHEDULE: "다른 시간으로 재설정할게요",
};

async function handleConflictChoice(action) {
  if (!pendingDecision || !savedDomConflict) return;
  const dom = savedDomConflict;
  savedDomConflict = null;

  hideSheet(
    document.getElementById("chatConflictDim"),
    document.getElementById("chatConflictSheet"),
  );
  setLastChoiceAction(action);

  addMessage(dom, CONFLICT_USER_LABELS[action] ?? action, "user");

  try {
    const result = await sendDecisionToBackend(pendingDecision.sessionId, action);
    setPendingDecision(null);
    _onResult(dom, result);
  } catch (error) {
    addMessage(dom, "선택 처리 중 오류가 발생했어요. 다시 시도해 주세요.", "bot");
    console.error(error);
  }
}

// --------------------------------------------------
// 추천 시트 (status 4: 시간 추천)
// --------------------------------------------------

export function showRecommendSheet(dom, message) {
  savedDomRecommend = dom;
  document.getElementById("recommendDesc").textContent = message || "";
  document.getElementById("recommendDim").classList.remove("hidden");
  document.getElementById("recommendSheet").classList.remove("hidden");
}

async function handleRecommendChoice(action) {
  if (!pendingDecision || !savedDomRecommend) return;
  const dom = savedDomRecommend;
  savedDomRecommend = null;

  hideSheet(
    document.getElementById("recommendDim"),
    document.getElementById("recommendSheet"),
  );
  setLastChoiceAction(action === "YES" ? "ACCEPT_RECOMMEND" : action);

  addMessage(dom, action === "YES" ? "이 시간으로 설정할게요" : "다른 시간으로 추천해주세요", "user");

  try {
    const result = await sendDecisionToBackend(pendingDecision.sessionId, action);
    setPendingDecision(null);
    _onResult(dom, result);
  } catch (error) {
    addMessage(dom, "선택 처리 중 오류가 발생했어요. 다시 시도해 주세요.", "bot");
    console.error(error);
  }
}

// --------------------------------------------------
// 완료 시트 (새 일정 없이 삭제/취소/재설정만 된 경우)
// --------------------------------------------------

export function showDoneSheet(title, schedule, label) {
  document.getElementById("chatDoneTitle").textContent = title;

  const infoEl = document.getElementById("chatDoneInfo");
  infoEl.innerHTML = "";

  if (schedule) {
    const titleEl = document.createElement("div");
    titleEl.className = "confirmTitle";
    titleEl.textContent = label
      ? `${label} · ${schedule.title || "제목 없음"}`
      : (schedule.title || "제목 없음");
    const timeEl = document.createElement("div");
    timeEl.className = "confirmTime";
    timeEl.textContent = schedule.time || "";
    infoEl.appendChild(titleEl);
    infoEl.appendChild(timeEl);
    infoEl.style.display = "";
  } else {
    infoEl.style.display = "none";
  }

  document.getElementById("chatDoneDim").classList.remove("hidden");
  document.getElementById("chatDoneSheet").classList.remove("hidden");
}

// --------------------------------------------------
// 이벤트 초기화 (bindChatEvents에서 한 번만 호출)
// onResult: handleBackendResult 콜백 (chat_result에서 주입)
// --------------------------------------------------

// --------------------------------------------------
// 시간 입력 시트 (status 5 / 6 / 7)
// --------------------------------------------------

export function showTimeInputSheet(dom, status, hintDate = null) {
  savedDomTime = dom;
  currentTimeStatus = status;

  const showStart = status === 5 || status === 7;
  const showEnd   = status === 6 || status === 7;

  document.getElementById("timeInputStartRow").classList.toggle("hidden", !showStart);
  document.getElementById("timeInputEndRow").classList.toggle("hidden", !showEnd);

  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const defaultDate = hintDate ?? today;
  if (showStart) document.getElementById("timeInputStartDate").value = defaultDate;
  if (showEnd)   document.getElementById("timeInputEndDate").value = defaultDate;

  document.getElementById("timeInputDim").classList.remove("hidden");
  document.getElementById("timeInputSheet").classList.remove("hidden");
}

function closeTimeInputSheet() {
  document.getElementById("timeInputDim").classList.add("hidden");
  document.getElementById("timeInputSheet").classList.add("hidden");
  savedDomTime = null;
  currentTimeStatus = null;
}

async function handleTimeInputSubmit() {
  if (!pendingDecision || !savedDomTime) return;

  const showStart = currentTimeStatus === 5 || currentTimeStatus === 7;
  const showEnd   = currentTimeStatus === 6 || currentTimeStatus === 7;

  const startAt = showStart
    ? buildApiDateTime(
        document.getElementById("timeInputStartDate"),
        document.getElementById("timeInputStartHour"),
        document.getElementById("timeInputStartMinute"),
      )
    : null;

  const endAt = showEnd
    ? buildApiDateTime(
        document.getElementById("timeInputEndDate"),
        document.getElementById("timeInputEndHour"),
        document.getElementById("timeInputEndMinute"),
      )
    : null;

  if (showStart && !startAt) { alert("시작 시간을 입력해 주세요."); return; }
  if (showEnd   && !endAt)   { alert("종료 시간을 입력해 주세요."); return; }

  const dom = savedDomTime;
  closeTimeInputSheet();

  try {
    const result = await sendTimeToBackend(pendingDecision.sessionId, startAt, endAt);
    setPendingDecision(null);
    _onResult(dom, result);
  } catch (error) {
    addMessage(dom, "시간 입력 처리 중 오류가 발생했어요. 다시 시도해 주세요.", "bot");
    console.error(error);
  }
}

// --------------------------------------------------

export function initSheets(onResult) {
  _onResult = onResult;

  const confirmDim = document.getElementById("chatConfirmDim");
  const confirmSheet = document.getElementById("chatConfirmSheet");
  const deleteDim = document.getElementById("chatDeleteDim");
  const deleteSheet = document.getElementById("chatDeleteSheet");

  // 확인 시트 — 저장
  document.getElementById("chatConfirmSaveBtn").addEventListener("click", () => {
    if (!pendingConfirmSchedule) return;
    if (selectedConfirmColor && pendingConfirmSchedule.id != null) {
      setEventColor(pendingConfirmSchedule.id, selectedConfirmColor);
    }
    hideSheet(confirmDim, confirmSheet);
    onScheduleRegistered();
    pendingConfirmSchedule = null;

    // YES → status 2/3 플로우: 확인 시트 닫은 후 충돌 시트 표시
    if (pendingConflictData) {
      const { status, message, dom: conflictDom } = pendingConflictData;
      pendingConflictData = null;
      showConflictSheet(conflictDom, status, message);
    }
  });

  // 확인 시트 — 일정 삭제 버튼
  document.getElementById("chatConfirmDeleteBtn").addEventListener("click", () => {
    if (!pendingConfirmSchedule) return;
    document.getElementById("chatDeleteTargetName").textContent =
      pendingConfirmSchedule.title || "제목 없음";
    deleteDim.classList.remove("hidden");
    deleteSheet.classList.remove("hidden");
  });

  // 삭제 확인
  document.getElementById("chatDeleteConfirmBtn").addEventListener("click", async () => {
    if (!pendingConfirmSchedule) return;
    const targetId = pendingConfirmSchedule.id;
    hideSheet(deleteDim, deleteSheet);
    hideSheet(confirmDim, confirmSheet);
    pendingConfirmSchedule = null;
    pendingConflictData = null;
    setConfirmShownEarly(false);

    try {
      await deleteSchedule(targetId);
      showToast("일정이 삭제됐어요.");
    } catch (err) {
      showToast("일정 삭제에 실패했어요. 잠시 후 다시 시도해 주세요.");
      console.error(err);
    }
  });

  // 삭제 취소
  document.getElementById("chatDeleteCancelBtn").addEventListener("click", () => {
    hideSheet(deleteDim, deleteSheet);
  });

  // 완료 시트 확인
  document.getElementById("chatDoneOkBtn").addEventListener("click", () => {
    hideSheet(
      document.getElementById("chatDoneDim"),
      document.getElementById("chatDoneSheet"),
    );
  });

  // 대체 시트 버튼
  document.getElementById("chatReplaceYesBtn").addEventListener("click", () => {
    handleReplaceChoice("YES");
  });
  document.getElementById("chatReplaceNoBtn").addEventListener("click", () => {
    handleReplaceChoice("NO");
  });
  document.getElementById("chatReplaceDim").addEventListener("click", () => {
    hideSheet(
      document.getElementById("chatReplaceDim"),
      document.getElementById("chatReplaceSheet"),
    );
    setPendingDecision(null);
    savedDom = null;
  });

  // 충돌 시트 버튼
  document.getElementById("chatConflictPrimaryBtn").addEventListener("click", () => {
    const status = parseInt(document.getElementById("chatConflictSheet").dataset.status, 10);
    handleConflictChoice(status === 2 ? "DELETE" : "CANCEL");
  });
  document.getElementById("chatConflictSecondaryBtn").addEventListener("click", () => {
    handleConflictChoice("RESCHEDULE");
  });
  document.getElementById("chatConflictDim").addEventListener("click", () => {
    hideSheet(
      document.getElementById("chatConflictDim"),
      document.getElementById("chatConflictSheet"),
    );
    setPendingDecision(null);
    savedDomConflict = null;
  });

  // 추천 시트 버튼
  document.getElementById("recommendYesBtn").addEventListener("click", () => {
    handleRecommendChoice("YES");
  });
  document.getElementById("recommendNoBtn").addEventListener("click", () => {
    handleRecommendChoice("NO");
  });
  document.getElementById("recommendDim").addEventListener("click", () => {
    hideSheet(
      document.getElementById("recommendDim"),
      document.getElementById("recommendSheet"),
    );
    setPendingDecision(null);
    savedDomRecommend = null;
  });

  // 시간 입력 시트 피커 초기화
  initTimePickerOptions(
    [document.getElementById("timeInputStartHour"), document.getElementById("timeInputEndHour")],
    [document.getElementById("timeInputStartMinute"), document.getElementById("timeInputEndMinute")],
  );

  document.getElementById("timeInputSubmitBtn").addEventListener("click", handleTimeInputSubmit);
  document.getElementById("timeInputDim").addEventListener("click", closeTimeInputSheet);
}
