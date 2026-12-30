// js/shared/analytics.js
// --------------------------------------------------
// 앱인토스 콘솔의 '핵심 지표(전환 지표)'에 연결할 이벤트 로깅 모음
//
// 콘솔 > 핵심 지표에서 아래 log_name을 커스텀 이벤트로 지정해요.
//   - 대표 전환: llm_chat_success
//   - 보조 전환: schedule_add_success, banner_ad_impression
//
// 주의
//   - 라이브 환경에서만 수집되고, 런칭 다음 날부터 콘솔에서 확인할 수 있어요.
//   - 개인정보(채팅 내용, 일정 제목 등)는 파라미터에 넣지 않아요.
//   - 로깅 실패가 앱 동작에 영향을 주지 않도록 모든 호출을 감싸요.
// --------------------------------------------------

import { Analytics } from "@apps-in-toss/web-framework";

export const EVENT_NAME = {
  LLM_CHAT_SUCCESS: "llm_chat_success",
  SCHEDULE_ADD_SUCCESS: "schedule_add_success",
  BANNER_AD_IMPRESSION: "banner_ad_impression",
};

// 어떤 이유로든 로깅이 실패해도 예외를 밖으로 내보내지 않아요
function safeLog(send) {
  try {
    const result = send();
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch {
    // 분석 로그 실패는 무시해요
  }
}

// 대표 전환: LLM 채팅 — 사용자가 보낸 메시지에 대해 LLM 응답을 정상적으로 받았을 때
// resultStatus: 백엔드 응답의 status 값 (메시지 내용은 보내지 않아요)
export function trackLlmChatSuccess(resultStatus) {
  safeLog(() =>
    Analytics.log({
      log_name: EVENT_NAME.LLM_CHAT_SUCCESS,
      log_type: "event",
      params: { result_status: resultStatus },
    }),
  );
}

// 보조 전환: 일정 추가 — 일정이 실제로 추가됐을 때
// source: "chat"(채팅으로 추가) | "manual"(캘린더에서 직접 추가)
// action: 채팅 흐름에서 사용자가 마지막으로 고른 분기 (없으면 "NEW")
export function trackScheduleAdded(source, action) {
  safeLog(() =>
    Analytics.log({
      log_name: EVENT_NAME.SCHEDULE_ADD_SUCCESS,
      log_type: "event",
      params: { source, action: action ?? "NEW" },
    }),
  );
}

// 보조 전환: 배너 광고 노출 — 배너 광고가 실제로 노출됐을 때
// placement: "chat" | "calendar"
export function trackBannerImpression(placement) {
  safeLog(() =>
    Analytics.impression({
      log_name: EVENT_NAME.BANNER_AD_IMPRESSION,
      placement,
    }),
  );
}
