// js/chat/chat_input.js
// 채팅 입력 이벤트 처리 및 LLM 호출

import { addMessage, addErrorWithRetry, showTypingIndicator, hideTypingIndicator } from "./chat_renderer.js";
import { sendToLLM } from "./chat_service.js";
import { handleBackendResult } from "./chat_result.js";
import { initSheets } from "./chat_sheets.js";
import { pendingDecision } from "./chat_state.js";
import { trackLlmChatSuccess } from "../shared/analytics.js";

const MAX_LENGTH = 500;

export function bindChatEvents(dom) {
  // 입력 길이 제한 + textarea 높이 자동 증가
  dom.input.addEventListener("input", () => {
    if (dom.input.value.length > MAX_LENGTH) {
      dom.input.value = dom.input.value.slice(0, MAX_LENGTH);
    }
    dom.input.style.height = "auto";
    dom.input.style.height = `${dom.input.scrollHeight}px`;
  });

  // 전송 버튼
  dom.sendButton.addEventListener("click", () => sendMessage(dom));

  // Enter 전송 / Shift+Enter 줄바꿈
  dom.input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendMessage(dom);
    }
  });

  // 바텀시트 이벤트 초기화 (handleBackendResult 콜백 주입)
  initSheets(handleBackendResult);
}

async function sendMessage(dom) {
  const text = dom.input.value.trim();
  if (!text) return;

  if (pendingDecision) {
    addMessage(dom, "먼저 위 선택지 중 하나를 선택해 주세요.", "bot");
    return;
  }

  addMessage(dom, text, "user");
  dom.input.value = "";
  dom.input.style.height = "48px";

  await callLLM(dom, text);

  dom.chat.scrollTop = dom.chat.scrollHeight;
}

async function callLLM(dom, text) {
  showTypingIndicator(dom);
  try {
    const result = await sendToLLM(text);
    trackLlmChatSuccess(result.status);
    handleBackendResult(dom, result);
  } catch (error) {
    addErrorWithRetry(dom, () => callLLM(dom, text));
    console.error(error);
  } finally {
    hideTypingIndicator(dom);
  }
}
