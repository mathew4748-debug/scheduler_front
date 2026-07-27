// js/chat/chat_sheets.js
// 채팅 페이지 바텀시트 — 렌더링·이벤트 처리
// handleBackendResult는 initSheets(onResult)로 주입받아 순환 참조 방지

import { sendDecisionToBackend, deleteSchedule, sendTimeToBackend } from "./chat_service.js";
import { initTimePickerOptions, buildApiDateTime } from "../shared/time_format.js";
import { getEventColor, setEventColor, getPaletteColors } from "../shared/event_color.js";
import { showToast } from "../shared/toast.js";
import { addMessage } from "./chat_renderer.js";
import { onConversationEnded } from "../shared/interstitial_ad.js";
import {
  pendingDecision, setPendingDecision,
  setLastChoiceAction,
  setConfirmShownEarly,
} from "./chat_state.js";

// TEMP: 백엔드 거부(startAt == endAt) 시 시트 유지/세션 보존 플로우를
// 샌드박스에서 테스트하기 위한 임시 플래그. 테스트 끝나면 false로 되돌릴 것.
const DEBUG_ALLOW_EQUAL_TIME = false;

// 시트별 dom 참조 (각 시트 open 시 저장, 응답 후 채팅 업데이트에 사용)
let savedDom = null;
let savedDomConflict = null;
let savedDomRecommend = null;
let savedDomTime = null;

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

// hintDate("YYYY-MM-DD" 또는 "YYYY-MM-DDTHH:mm:ss")에서 날짜/시/분을 추출해요
// 분은 피커 옵션이 00/30뿐이라 30분 미만은 00, 이상은 30으로 맞춰요 (예: 10분→00, 40분→30)
function parseHintDate(hintDate) {
  if (!hintDate) return null;
  const match = String(hintDate).match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!match) return null;
  const [, date, hour, minute] = match;
  return {
    date,
    hour: hour ?? null,
    minute: minute != null ? (Number(minute) < 30 ? "00" : "30") : null,
  };
}

// hour/minute을 deltaMinutes만큼 옮겨요. 하루 범위(00:00~23:30)를 벗어나지 않게 클램프하고,
// 분은 30분 단위 옵션만 있으니 내림해서 맞춰요
function shiftTime(hour, minute, deltaMinutes) {
  const DAY_MAX = 23 * 60 + 30;
  let total = Number(hour) * 60 + Number(minute) + deltaMinutes;
  total = Math.max(0, Math.min(DAY_MAX, total));
  total = Math.floor(total / 30) * 30;
  return { hour: pad2(Math.floor(total / 60)), minute: pad2(total % 60) };
}

// select 옵션을 다시 그려요. 기존 선택 값이 목록에 남아 있으면 유지하고,
// 아니면 fallback으로 맞춰요. values가 비어 있으면(선택 가능한 값이 없으면) 건드리지 않아요.
// 현재 값이 빈칸("")이었다면 — 아직 사용자가 고르지 않은 상태 — placeholder 옵션(예: "시"/"분")을
// 다시 넣어 빈칸을 유지하고, select에 "isEmpty" 클래스를 붙여 옅은 색으로 표시해요.
function rebuildTimeOptions(sel, values, labelFn, fallback, placeholder) {
  const prev = sel.value;
  const wasBlank = prev === "";
  sel.innerHTML = "";
  if (wasBlank) {
    const blankOpt = document.createElement("option");
    blankOpt.value = ""; // textContent만 있으면 value가 텍스트를 따라가 버려서 명시적으로 지정
    blankOpt.textContent = placeholder;
    blankOpt.disabled = true;
    sel.appendChild(blankOpt);
  }
  values.forEach((v) => {
    const opt = document.createElement("option");
    opt.value = v;
    opt.textContent = labelFn(v);
    sel.appendChild(opt);
  });
  if (wasBlank) {
    sel.value = "";
    sel.classList.add("isEmpty");
  } else if (values.length > 0) {
    sel.value = values.includes(prev) ? prev : fallback;
    sel.classList.remove("isEmpty");
  }
}

// 시/분 select의 선택 가능 범위를 제한해요. 범위 밖 옵션은 목록에서 제거해 선택할 수 없게 해요.
// bound({ hour, minute })가 없으면 전체 허용.
// type이 "min"이면 bound보다 늦은 시각만, "max"면 이른 시각만 남겨요 (bound와 같은 시각은 제외 — 엄격 부등호).
function limitTimeOptions(hourSel, minuteSel, bound, type) {
  const pad = (n) => String(n).padStart(2, "0");
  const allHours = Array.from({ length: 24 }, (_, h) => pad(h));

  if (!bound) {
    rebuildTimeOptions(hourSel, allHours, (v) => `${Number(v)}시`, "09", "시");
    rebuildTimeOptions(minuteSel, ["00", "30"], (v) => `${v}분`, "00", "분");
    return;
  }

  const boundHour = Number(bound.hour);
  const boundMinute = Number(bound.minute);
  // bound와 같은 시(hour)일 때, 분(00/30) 중 이후/이전인 값이 하나라도 있는지
  // DEBUG_ALLOW_EQUAL_TIME이면 bound와 같은 분도 허용(엄격 부등호 → 포함 부등호)
  const boundHourHasRoom = DEBUG_ALLOW_EQUAL_TIME
    ? true
    : (type === "min" ? boundMinute < 30 : boundMinute > 0);

  const hours = allHours.filter((h) => {
    const hn = Number(h);
    if (hn === boundHour) return boundHourHasRoom;
    return type === "min" ? hn > boundHour : hn < boundHour;
  });
  const hourFallback = type === "min" ? hours[0] : hours[hours.length - 1];
  rebuildTimeOptions(hourSel, hours, (v) => `${Number(v)}시`, hourFallback, "시");

  const sameHour = hours.length > 0 && Number(hourSel.value) === boundHour;
  const minutes = !sameHour
    ? ["00", "30"]
    : ["00", "30"].filter((m) => {
        const mn = Number(m);
        if (DEBUG_ALLOW_EQUAL_TIME) return type === "min" ? mn >= boundMinute : mn <= boundMinute;
        return type === "min" ? mn > boundMinute : mn < boundMinute;
      });
  const minuteFallback = type === "min" ? minutes[0] : minutes[minutes.length - 1];
  rebuildTimeOptions(minuteSel, minutes, (v) => `${v}분`, minuteFallback, "분");
}

// --------------------------------------------------
// 커스텀 달력 (날짜 필드는 readonly, 탭하면 아래 달력 패널이 열려요)
// 값은 dataset.iso("YYYY-MM-DD")에 보관하고 화면에는 "2026. 7. 21." 형태로 표시해요
// --------------------------------------------------

let calTarget = null; // "start" | "end"
let calViewYear = 0;
let calViewMonth = 0; // 0~11

const pad2 = (n) => String(n).padStart(2, "0");

function setDateField(el, iso) {
  el.dataset.iso = iso;
  const [y, m, d] = iso.split("-").map(Number);
  el.value = `${y}. ${m}. ${d}.`;
}

function clearDateField(el) {
  delete el.dataset.iso;
  el.value = "";
}

// hour/minute select를 빈칸(미선택) 상태로 만들어요.
// 네이티브 select는 값이 없는 상태를 표현하려면 value="" 옵션이 실제로 있어야 해요
function setTimeBlank(hourSel, minuteSel) {
  [[hourSel, "시"], [minuteSel, "분"]].forEach(([sel, placeholder]) => {
    let blankOpt = sel.querySelector('option[value=""]');
    if (!blankOpt) {
      blankOpt = document.createElement("option");
      sel.insertBefore(blankOpt, sel.firstChild);
    }
    blankOpt.value = ""; // textContent만 있으면 value가 텍스트를 따라가 버려서 명시적으로 지정
    blankOpt.textContent = placeholder;
    blankOpt.disabled = true;
    sel.value = "";
    sel.classList.add("isEmpty");
  });
}

function getDateISO(el) {
  return el.dataset.iso || "";
}

function dateFieldOf(target) {
  return document.getElementById(target === "start" ? "timeInputStartDate" : "timeInputEndDate");
}

function openCalendar(target) {
  const panel = document.getElementById("timeInputCalendar");
  // 같은 필드를 다시 탭하면 닫아요
  if (calTarget === target && !panel.classList.contains("hidden")) {
    closeCalendar();
    return;
  }
  calTarget = target;
  const iso = getDateISO(dateFieldOf(target));
  const base = iso ? new Date(iso + "T00:00:00") : new Date();
  calViewYear = base.getFullYear();
  calViewMonth = base.getMonth();
  renderCalendar();
  panel.classList.remove("hidden");
}

function closeCalendar() {
  document.getElementById("timeInputCalendar").classList.add("hidden");
  calTarget = null;
}

function moveCalendarMonth(delta) {
  calViewMonth += delta;
  if (calViewMonth < 0) { calViewMonth = 11; calViewYear--; }
  if (calViewMonth > 11) { calViewMonth = 0; calViewYear++; }
  renderCalendar();
}

function renderCalendar() {
  document.getElementById("timeInputCalTitle").textContent = `${calViewYear}년 ${calViewMonth + 1}월`;

  // 종료 달력은 시작 날짜 이후만, 시작 달력은 종료 날짜 이전만 선택 가능
  const min = calTarget === "end" ? getDateISO(dateFieldOf("start")) : "";
  const max = calTarget === "start" ? getDateISO(dateFieldOf("end")) : "";
  const selectedIso = getDateISO(dateFieldOf(calTarget));
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;

  const grid = document.getElementById("timeInputCalGrid");
  grid.innerHTML = "";

  ["일", "월", "화", "수", "목", "금", "토"].forEach((name) => {
    const cell = document.createElement("div");
    cell.className = "calDow";
    cell.textContent = name;
    grid.appendChild(cell);
  });

  const firstDow = new Date(calViewYear, calViewMonth, 1).getDay();
  const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();

  for (let i = 0; i < firstDow; i++) {
    grid.appendChild(document.createElement("div"));
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${calViewYear}-${pad2(calViewMonth + 1)}-${pad2(day)}`;
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "calDay"
      + (iso === selectedIso ? " selected" : "")
      + (iso === todayIso ? " today" : "");
    cell.textContent = String(day);
    cell.disabled = Boolean((min && iso < min) || (max && iso > max));
    cell.addEventListener("click", () => {
      setDateField(dateFieldOf(calTarget), iso);
      closeCalendar();
      refreshTimeConstraints();
    });
    grid.appendChild(cell);
  }
}

// 시트를 연 뒤 시/분 select를 한 번이라도 직접 바꿨는지 여부.
// 터치 전에는 상호 제약을 걸지 않아 어느 쪽이든 자유롭게 먼저 정할 수 있고,
// 한 번 바꾸면 그 순간부터 시작 ≤ 종료 상호 제약이 켜져요.
let timeInputTouched = false;

// 시작/종료가 우연히 같은 시각이 되지 않도록 종료를 한 슬롯(30분) 뒤로 밀어요.
// 옵션 목록은 건드리지 않고 값만 조정해요 (터치 전엔 자유롭게 선택할 수 있어야 하므로)
function nudgeEndIfEqual() {
  if (DEBUG_ALLOW_EQUAL_TIME) return; // TEMP: 같은 시각 테스트를 위해 자동 보정을 건너뜀

  const startIso = getDateISO(document.getElementById("timeInputStartDate"));
  const endIso = getDateISO(document.getElementById("timeInputEndDate"));
  if (!startIso || !endIso || startIso !== endIso) return;

  const startHour   = document.getElementById("timeInputStartHour");
  const startMinute = document.getElementById("timeInputStartMinute");
  const endHour   = document.getElementById("timeInputEndHour");
  const endMinute = document.getElementById("timeInputEndMinute");
  // 아직 시간을 고르지 않은(빈칸) 필드는 건드리지 않아요
  if (!startHour.value || !startMinute.value || !endHour.value || !endMinute.value) return;
  if (startHour.value !== endHour.value || startMinute.value !== endMinute.value) return;

  if (endMinute.value === "00") {
    endMinute.value = "30";
  } else {
    endHour.value = String((Number(endHour.value) + 1) % 24).padStart(2, "0");
    endMinute.value = "00";
  }
}

// 터치 전이면 값만 살짝 보정하고, 터치 후면 상호 제약(syncTimeOrder)을 적용해요
function refreshTimeConstraints() {
  if (timeInputTouched) {
    syncTimeOrder();
  } else {
    nudgeEndIfEqual();
  }
}

// 시작 ≤ 종료 순서 보장: 날짜가 같은 경우에만 시간 select를 제한해요
// (종료는 시작 시간 이후만, 시작은 종료 시간 이전만 / 날짜 자체는 달력에서 범위 밖 선택 불가)
function syncTimeOrder() {
  const startHour   = document.getElementById("timeInputStartHour");
  const startMinute = document.getElementById("timeInputStartMinute");
  const endHour   = document.getElementById("timeInputEndHour");
  const endMinute = document.getElementById("timeInputEndMinute");

  const startIso = getDateISO(document.getElementById("timeInputStartDate"));
  const endIso = getDateISO(document.getElementById("timeInputEndDate"));

  const sameDay = Boolean(startIso) && startIso === endIso;
  // 반대쪽이 아직 빈칸이면(값 없음) 제약을 걸 기준이 없는 거라 null로 취급해요
  // (Number("")가 0으로 취급돼 "00:00"으로 오인되는 걸 방지)
  const startBound = sameDay && startHour.value && startMinute.value
    ? { hour: startHour.value, minute: startMinute.value }
    : null;
  const endBound = sameDay && endHour.value && endMinute.value
    ? { hour: endHour.value, minute: endMinute.value }
    : null;

  limitTimeOptions(endHour, endMinute, startBound, "min");
  limitTimeOptions(startHour, startMinute, endBound, "max");
}

function showTimeInputError(message) {
  const el = document.getElementById("timeInputError");
  el.textContent = message;
  el.classList.remove("hidden");
}

function hideTimeInputError() {
  document.getElementById("timeInputError").classList.add("hidden");
}

export function showTimeInputSheet(dom, status, hintDate = null) {
  savedDomTime = dom;
  hideTimeInputError();

  // 시작/종료 피커를 항상 함께 보여주고, 양쪽 모두 자유롭게 수정할 수 있어요
  document.getElementById("timeInputStartRow").classList.remove("hidden");
  document.getElementById("timeInputEndRow").classList.remove("hidden");

  // 이전 호출에서 제한된 옵션이 남아 있을 수 있으니 전체 목록으로 초기화해요
  limitTimeOptions(
    document.getElementById("timeInputStartHour"),
    document.getElementById("timeInputStartMinute"),
    null,
  );
  limitTimeOptions(
    document.getElementById("timeInputEndHour"),
    document.getElementById("timeInputEndMinute"),
    null,
  );

  closeCalendar();

  const startDateEl = document.getElementById("timeInputStartDate");
  const endDateEl = document.getElementById("timeInputEndDate");
  const startEl = { hour: document.getElementById("timeInputStartHour"), minute: document.getElementById("timeInputStartMinute") };
  const endEl = { hour: document.getElementById("timeInputEndHour"), minute: document.getElementById("timeInputEndMinute") };

  if (status === 7) {
    // 둘 다 확정된 게 없는 상태 → 힌트가 있어도 무시하고 날짜/시간 모두 빈칸으로 시작해요.
    // 한쪽만 채워져도 반대쪽은 빈칸을 유지하되, 위 제약 로직(syncTimeOrder)이
    // 값이 실제로 채워진 쪽만 기준으로 삼아서(빈칸은 null 취급) 반대쪽 옵션을 좁혀줘요.
    clearDateField(startDateEl);
    clearDateField(endDateEl);
    setTimeBlank(startEl.hour, startEl.minute);
    setTimeBlank(endEl.hour, endEl.minute);
  } else {
    const d = new Date();
    const today = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const hint = parseHintDate(hintDate);
    const defaultDate = hint?.date ?? today;
    setDateField(startDateEl, defaultDate);
    setDateField(endDateEl, defaultDate);

    // status 6은 시작이, status 5는 종료가 이미 확정된 값이라 힌트를 그대로 넣고,
    // 입력이 필요한 반대쪽엔 힌트에서 30분 띄운 값을 기본으로 줘요(둘이 겹치지 않게)
    if (hint?.hour != null) {
      if (status === 6) {
        startEl.hour.value = hint.hour;
        startEl.minute.value = hint.minute;
        const shifted = shiftTime(hint.hour, hint.minute, 30);
        endEl.hour.value = shifted.hour;
        endEl.minute.value = shifted.minute;
      } else {
        endEl.hour.value = hint.hour;
        endEl.minute.value = hint.minute;
        const shifted = shiftTime(hint.hour, hint.minute, -30);
        startEl.hour.value = shifted.hour;
        startEl.minute.value = shifted.minute;
      }
    }
  }

  // status 5/6은 한쪽이 이미 확정된 값이라 처음부터 상호 제약을 켜고,
  // status 7(둘 다 모름)만 터치 전엔 자유롭게 두다가 첫 조작부터 제약을 켜요
  timeInputTouched = status !== 7;
  refreshTimeConstraints();

  document.getElementById("timeInputDim").classList.remove("hidden");
  document.getElementById("timeInputSheet").classList.remove("hidden");
}

function closeTimeInputSheet() {
  closeCalendar();
  document.getElementById("timeInputDim").classList.add("hidden");
  document.getElementById("timeInputSheet").classList.add("hidden");
  savedDomTime = null;
}

async function handleTimeInputSubmit() {
  if (!pendingDecision || !savedDomTime) return;

  // 날짜는 dataset.iso("YYYY-MM-DD")에 저장돼 있어 value 형태로 감싸서 전달해요
  const startAt = buildApiDateTime(
    { value: getDateISO(document.getElementById("timeInputStartDate")) },
    document.getElementById("timeInputStartHour"),
    document.getElementById("timeInputStartMinute"),
  );

  const endAt = buildApiDateTime(
    { value: getDateISO(document.getElementById("timeInputEndDate")) },
    document.getElementById("timeInputEndHour"),
    document.getElementById("timeInputEndMinute"),
  );

  if (!startAt) { showTimeInputError("시작 시간을 입력해 주세요."); return; }
  if (!endAt)   { showTimeInputError("종료 시간을 입력해 주세요."); return; }

  // DEBUG_ALLOW_EQUAL_TIME이면 같은 시각도 그대로 백엔드로 보내 거부 플로우를 테스트해요
  if (!DEBUG_ALLOW_EQUAL_TIME && new Date(endAt) <= new Date(startAt)) {
    showTimeInputError("종료 시간은 시작 시간보다 늦어야 해요.");
    return;
  }

  hideTimeInputError();
  const dom = savedDomTime;
  const submitBtn = document.getElementById("timeInputSubmitBtn");
  submitBtn.disabled = true; // 응답 대기 중 중복 제출 방지

  try {
    const result = await sendTimeToBackend(pendingDecision.sessionId, startAt, endAt);
    // 성공한 경우에만 시트를 닫고 세션을 정리해요
    closeTimeInputSheet();
    setPendingDecision(null);
    _onResult(dom, result);
  } catch (error) {
    // 실패하면 시트를 열어둔 채 오류를 알려, 사용자가 시간을 고쳐 다시 제출할 수 있게 해요
    // (시트를 닫고 pendingDecision을 남기면 이후 입력이 계속 막혀 정지 상태가 돼요)
    showTimeInputError("시간 저장에 실패했어요. 시간을 확인하고 다시 시도해 주세요.");
    console.error(error);
  } finally {
    submitBtn.disabled = false;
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
    onConversationEnded();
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

  // 시/분을 처음 직접 바꾸는 순간부터 시작 ≤ 종료 상호 제약을 켜요
  [
    "timeInputStartHour", "timeInputStartMinute",
    "timeInputEndHour", "timeInputEndMinute",
  ].forEach((id) => {
    document.getElementById(id).addEventListener("change", (e) => {
      // 실제 값을 골랐으니 남아있던 빈 옵션과 placeholder 스타일을 제거해요
      const blankOpt = e.target.querySelector('option[value=""]');
      if (e.target.value !== "" && blankOpt) blankOpt.remove();
      if (e.target.value !== "") e.target.classList.remove("isEmpty");

      timeInputTouched = true;
      syncTimeOrder();
    });
  });

  // 날짜 필드 탭 → 커스텀 달력 열기/닫기
  document.getElementById("timeInputStartDate").addEventListener("click", () => openCalendar("start"));
  document.getElementById("timeInputEndDate").addEventListener("click", () => openCalendar("end"));
  document.getElementById("timeInputCalPrev").addEventListener("click", () => moveCalendarMonth(-1));
  document.getElementById("timeInputCalNext").addEventListener("click", () => moveCalendarMonth(1));

  document.getElementById("timeInputSubmitBtn").addEventListener("click", handleTimeInputSubmit);
  // document.getElementById("timeInputDim").addEventListener("click", closeTimeInputSheet);
}
