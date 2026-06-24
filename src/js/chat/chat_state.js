// js/chat/chat_state.js
// chat_result ↔ chat_sheets 간 공유 상태
// ES 모듈 live binding으로 읽기, setter 함수로 쓰기

// 백엔드가 사용자 선택을 기다리는 상태 { sessionId, status }
export let pendingDecision = null;
export function setPendingDecision(v) { pendingDecision = v; }

// 마지막으로 선택한 분기 액션 (대체/삭제/재설정 타이틀 구분용)
export let lastChoiceAction = null;
export function setLastChoiceAction(v) { lastChoiceAction = v; }

// 직전 분기에서 표시된 일정 (완료 시트에 표시)
export let lastDisplayedSchedule = null;
export function setLastDisplayedSchedule(v) { lastDisplayedSchedule = v; }

// 확인 시트를 먼저 표시한 경우 (status 0에서 중복 방지)
export let confirmShownEarly = false;
export function setConfirmShownEarly(v) { confirmShownEarly = v; }
