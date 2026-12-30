// js/chat/chat_result.js
// 백엔드 응답 분기 처리

import { addMessage, addScheduleCard, addChoiceButtons } from "./chat_renderer.js";
import { sendDecisionToBackend } from "./chat_service.js";
import { onConversationEnded } from "../shared/interstitial_ad.js";
import { trackScheduleAdded } from "../shared/analytics.js";
import {
  pendingDecision, setPendingDecision,
  lastChoiceAction, setLastChoiceAction,
  lastDisplayedSchedule, setLastDisplayedSchedule,
  confirmShownEarly, setConfirmShownEarly,
} from "./chat_state.js";
import {
  showConfirmSheet,
  showReplaceSheet,
  showConflictSheet,
  showRecommendSheet,
  showDoneSheet,
  showTimeInputSheet,
  setPendingConflictData,
} from "./chat_sheets.js";

export function handleBackendResult(dom, result) {
  const displayMessage = result.message;

  if (displayMessage) {
    addMessage(dom, displayMessage, "bot");
  }

  if (result.schedule) {
    setLastDisplayedSchedule(result.schedule);
    if (result.status !== 0 && result.status !== 2 && result.status !== 3 && result.status !== 4) {
      addScheduleCard(dom, result.schedule.title, result.schedule.time);
    }
  }

  if (result.status === 0) {
    setPendingDecision(null);
    if (result.schedule) {
      const TITLE_MAP = {
        YES:              "일정이 대체됐어요",
        ACCEPT_RECOMMEND: "일정이 추가됐어요",
        DELETE:           "일정이 저장됐어요",
        RESCHEDULE:       "일정이 재설정됐어요",
      };
      const title = TITLE_MAP[lastChoiceAction] ?? "일정이 추가됐어요";
      const choiceAction = lastChoiceAction;
      setLastChoiceAction(null);
      setLastDisplayedSchedule(null);
      if (!confirmShownEarly) {
        showConfirmSheet(result.schedule, title);
        trackScheduleAdded("chat", choiceAction);
      }
      setConfirmShownEarly(false);
    } else if (["DELETE", "CANCEL", "RESCHEDULE"].includes(lastChoiceAction)) {
      const DONE_TITLE_MAP = {
        DELETE:     "기존 일정이 삭제됐어요",
        CANCEL:     "새 일정이 취소됐어요",
        RESCHEDULE: "일정이 재설정됐어요",
      };
      const DONE_LABEL_MAP = {
        DELETE:     "기존 일정",
        CANCEL:     "새 일정",
        RESCHEDULE: null,
      };
      const title = DONE_TITLE_MAP[lastChoiceAction];
      const label = DONE_LABEL_MAP[lastChoiceAction] ?? null;
      const prevSchedule = confirmShownEarly ? null : lastDisplayedSchedule;
      setLastChoiceAction(null);
      setLastDisplayedSchedule(null);
      setConfirmShownEarly(false);
      showDoneSheet(title, prevSchedule, label);
    } else {
      setLastChoiceAction(null);
      setLastDisplayedSchedule(null);
      setConfirmShownEarly(false);
      onConversationEnded();
    }
    return;
  }

  setPendingDecision({ sessionId: result.sessionId, status: result.status });

  if (result.status === 5 || result.status === 6 || result.status === 7) {
    showTimeInputSheet(dom, result.status, result.hintDate);
    return;
  }

  if (result.status === 1) {
    showReplaceSheet(dom, displayMessage);
    return;
  }

  if (result.status === 4) {
    showRecommendSheet(dom, displayMessage);
    return;
  }

  if (result.status === 2 || result.status === 3) {
    // YES(대체) 후 status 2/3: 확인 시트를 먼저 띄운 뒤 충돌 시트 표시
    if (lastChoiceAction === "YES" && result.schedule) {
      setConfirmShownEarly(true);
      setPendingConflictData({ status: result.status, message: displayMessage, dom });
      showConfirmSheet(result.schedule, "일정이 대체됐어요");
      trackScheduleAdded("chat", lastChoiceAction);
      return;
    }
    showConflictSheet(dom, result.status, displayMessage);
    return;
  }

  const choices = getChoicesByStatus(result.status);

  if (choices.length === 0) {
    addMessage(dom, "처리할 수 없는 상태예요. 잠시 후 다시 시도해주세요.", "bot");
    console.warn("알 수 없는 status:", result.status);
    setPendingDecision(null);
    return;
  }

  addChoiceButtons(dom, choices, async (choice) => {
    await handleChoiceSelect(dom, choice);
  });
}

async function handleChoiceSelect(dom, choice) {
  if (!pendingDecision) {
    addMessage(dom, "처리할 선택지가 없어요.", "bot");
    return;
  }

  setLastChoiceAction(choice.action);

  try {
    const result = await sendDecisionToBackend(pendingDecision.sessionId, choice.action);
    setPendingDecision(null);
    handleBackendResult(dom, result);
  } catch (error) {
    addMessage(dom, "선택 처리 중 오류가 발생했어요. 다시 시도해 주세요.", "bot");
    console.error(error);
  }
}

function getChoicesByStatus(status) {
  if (status === 1) return [
    { label: "네, 새 일정으로 대체할게요", action: "YES" },
    { label: "아니요, 기존 일정을 유지할게요", action: "NO" },
  ];
  if (status === 2) return [
    { label: "기존 일정을 삭제할게요", action: "DELETE" },
    { label: "기존 일정을 다른 시간으로 재설정할게요", action: "RESCHEDULE" },
  ];
  if (status === 3) return [
    { label: "새 일정을 취소할게요", action: "CANCEL" },
    { label: "새 일정을 다른 시간으로 재설정할게요", action: "RESCHEDULE" },
  ];
  if (status === 4) return [
    { label: "네, 이 시간으로 설정할게요", action: "YES" },
    { label: "다른 시간으로 추천해주세요", action: "NO" },
  ];
  return [];
}
