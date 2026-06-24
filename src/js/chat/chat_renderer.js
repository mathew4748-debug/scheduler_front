// js/chat/chat_renderer.js
// 채팅창 DOM 렌더링 전용
// "무엇을 보여줄지"가 아니라 "어떻게 그릴지"만 담당한다.

import { parseScheduleFromMsg } from "./chat_parser.js";
import { formatDateLabel } from "../shared/time_format.js";

const DISCLAIMER_TEXT = "캘리는 AI 비서이며 실수할 수 있어요. 중요한 일정은 한 번 더 확인해 주세요.";

// 디스클레이머를 항상 채팅창 맨 아래에 1개만 유지
function ensureDisclaimer(chatEl) {
  let el = chatEl.querySelector(".chatDisclaimer");
  if (!el) {
    el = document.createElement("div");
    el.className = "chatDisclaimer";
    el.textContent = DISCLAIMER_TEXT;
  }
  chatEl.appendChild(el);
}

// 타이핑 인디케이터 표시 + 디스클레이머 숨김
export function showTypingIndicator(dom) {
  const disclaimer = dom.chat.querySelector(".chatDisclaimer");
  if (disclaimer) disclaimer.style.display = "none";

  let indicator = document.getElementById("typingIndicator");
  if (!indicator) {
    indicator = document.createElement("div");
    indicator.id = "typingIndicator";
    indicator.classList.add("message", "bot", "typingIndicator");
    for (let i = 0; i < 3; i++) {
      indicator.appendChild(document.createElement("span"));
    }
  }
  dom.chat.appendChild(indicator);
  dom.chat.scrollTop = dom.chat.scrollHeight;
}

// 타이핑 인디케이터 제거 + 디스클레이머 복원
export function hideTypingIndicator(dom) {
  const indicator = document.getElementById("typingIndicator");
  if (indicator) indicator.remove();

  const disclaimer = dom.chat.querySelector(".chatDisclaimer");
  if (disclaimer) disclaimer.style.display = "";
}

// 페이지 초기 상태 세팅
export function initChatPage(dom) {
  dom.chat.scrollTop = dom.chat.scrollHeight;
}

// 일반 채팅 메시지 추가
export function addMessage(dom, text, type) {
  const div = document.createElement("div");
  div.classList.add("message", type);
  div.innerText = text;
  dom.chat.appendChild(div);
  ensureDisclaimer(dom.chat);
  dom.chat.scrollTop = dom.chat.scrollHeight + 100;
}

// 일정 카드 추가
export function addScheduleCard(dom, title, time) {
  const card = document.createElement("div");
  card.classList.add("card");

  const titleEl = document.createElement("strong");
  titleEl.textContent = title ?? "제목 없음";

  const timeEl = document.createElement("div");
  timeEl.textContent = time ?? "";

  card.appendChild(titleEl);
  card.appendChild(document.createElement("br"));
  card.appendChild(timeEl);

  dom.chat.appendChild(card);
  ensureDisclaimer(dom.chat);
  dom.chat.scrollTop = dom.chat.scrollHeight;
}

// 오류 버블 + 다시 시도 버튼
export function addErrorWithRetry(dom, onRetry) {
  const wrapper = document.createElement("div");
  wrapper.classList.add("message", "bot", "errorMessage");

  const text = document.createElement("span");
  text.textContent = "메시지 전송에 실패했어요.";

  const retryBtn = document.createElement("button");
  retryBtn.classList.add("retryBtn");
  retryBtn.textContent = "다시 시도";
  retryBtn.addEventListener("click", () => {
    wrapper.remove();
    onRetry();
  });

  wrapper.appendChild(text);
  wrapper.appendChild(retryBtn);
  dom.chat.appendChild(wrapper);
  ensureDisclaimer(dom.chat);
  dom.chat.scrollTop = dom.chat.scrollHeight;
}

// 선택 버튼 추가
export function addChoiceButtons(dom, choices, onSelect) {
  const wrapper = document.createElement("div");
  wrapper.classList.add("choiceBox");

  choices.forEach((choice) => {
    const button = document.createElement("button");
    button.classList.add("choiceButton");
    button.textContent = choice.label;

    button.addEventListener("click", () => {
      wrapper.querySelectorAll("button").forEach((btn) => { btn.disabled = true; });
      onSelect(choice);
    });

    wrapper.appendChild(button);
  });

  dom.chat.appendChild(wrapper);
  ensureDisclaimer(dom.chat);
  dom.chat.scrollTop = dom.chat.scrollHeight;
}

// ─── 히스토리 렌더링 ───────────────────────────────────────

// 백엔드에 저장된 사용자 액션 코드 → 한글 표시 매핑
const ACTION_LABELS = {
  YES:        "대체할게요",
  NO:         "유지할게요",
  DELETE:     "삭제할게요",
  CANCEL:     "취소할게요",
  RESCHEDULE: "재설정할게요",
};

// 히스토리 메시지 표시용 텍스트 변환
function resolveHistoryMessage(role, message) {
  if (role === "USER" && ACTION_LABELS[message]) {
    return ACTION_LABELS[message];
  }
  if (role === "SYSTEM") {
    if (message.includes("충돌합니다") && message.includes("대체하시겠습니까")) {
      const newInfo = parseScheduleFromMsg(message, "새 일정");
      const oldInfo = parseScheduleFromMsg(message, "기존 일정");
      if (newInfo && oldInfo) {
        return `일정이 겹쳐요\n새 일정 · ${newInfo.title}\n${newInfo.time}\n기존 일정 · ${oldInfo.title}\n${oldInfo.time}`;
      }
      return "일정이 겹쳐요.";
    }
    if (message.includes("삭제하시겠습니까") && message.includes("재설정하시겠습니까")) {
      const info = parseScheduleFromMsg(message, "기존 일정");
      if (info) return `기존 일정을 어떻게 할까요?\n기존 일정 · ${info.title}\n${info.time}`;
      return "기존 일정을 어떻게 할까요?";
    }
    if (message.includes("취소하시겠습니까") && message.includes("재설정하시겠습니까")) {
      const info = parseScheduleFromMsg(message, "새 일정");
      if (info) return `새 일정을 어떻게 할까요?\n새 일정 · ${info.title}\n${info.time}`;
      return "새 일정을 어떻게 할까요?";
    }
    if (message.includes("추천합니다") && message.includes("설정하시겠습니까")) {
      const m = message.match(/^(.+?) 일정을 (\d{2}월 \d{2}일 \d{2}:\d{2}) ~ \d{2}월 \d{2}일 (\d{2}:\d{2})으로 추천합니다/);
      if (m) return `다른 시간을 추천했어요\n새 일정 · ${m[1]}\n${m[2]} ~ ${m[3]}`;
      return "다른 시간을 추천했어요.";
    }
  }
  return message;
}

// 페이지 단위 메시지 배치 렌더링 (날짜 구분선 포함)
// prepend=false: 하단 추가(초기 로드), prepend=true: 상단 추가(이전 내역)
export function renderHistoryPage(dom, messages, prepend = false) {
  if (!messages || messages.length === 0) return;

  if (prepend) {
    const existingTopSeparator = dom.chat.querySelector(".dateSeparator");
    const existingTopDate = existingTopSeparator?.dataset.date;
    const lastNewDate = messages[messages.length - 1].createdAt.split("T")[0];

    const fragment = document.createDocumentFragment();
    let prevDate = null;

    messages.forEach((chat) => {
      const dateKey = chat.createdAt.split("T")[0];
      if (dateKey !== prevDate) {
        const sep = document.createElement("div");
        sep.classList.add("dateSeparator");
        sep.dataset.date = dateKey;
        const span = document.createElement("span");
        span.textContent = formatDateLabel(dateKey);
        sep.appendChild(span);
        fragment.appendChild(sep);
        prevDate = dateKey;
      }
      const div = document.createElement("div");
      div.classList.add("message", chat.role === "USER" ? "user" : "bot");
      div.innerText = resolveHistoryMessage(chat.role, chat.message);
      fragment.appendChild(div);
    });

    dom.chat.insertBefore(fragment, dom.chat.firstChild);

    if (existingTopDate && lastNewDate === existingTopDate) {
      existingTopSeparator.remove();
    }
    ensureDisclaimer(dom.chat);

  } else {
    let prevDate = null;

    messages.forEach((chat) => {
      const dateKey = chat.createdAt.split("T")[0];
      if (dateKey !== prevDate) {
        const sep = document.createElement("div");
        sep.classList.add("dateSeparator");
        sep.dataset.date = dateKey;
        const span = document.createElement("span");
        span.textContent = formatDateLabel(dateKey);
        sep.appendChild(span);
        dom.chat.appendChild(sep);
        prevDate = dateKey;
      }
      const div = document.createElement("div");
      div.classList.add("message", chat.role === "USER" ? "user" : "bot");
      div.innerText = resolveHistoryMessage(chat.role, chat.message);
      dom.chat.appendChild(div);
    });
    ensureDisclaimer(dom.chat);
  }
}

// 모든 이전 내역을 다 불러왔을 때 상단에 배지 표시
export function showAllHistoryLoadedBadge(dom) {
  if (dom.chat.querySelector(".allHistoryLoaded")) return;
  const badge = document.createElement("div");
  badge.classList.add("allHistoryLoaded");
  badge.textContent = "처음 대화부터 보고 있어요";
  dom.chat.insertBefore(badge, dom.chat.firstChild);
}
