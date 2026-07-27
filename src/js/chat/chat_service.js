// js/chat/chat_service.js
// --------------------------------------------------
// 메인 채팅 페이지에서 사용하는 서버 통신 전용 파일
// - 사용자 입력 전송
// - 분기 선택 결과 전송
// - 백엔드 응답 형태 통일
// --------------------------------------------------

import { getStoredAnonymousKeyHash } from "../auth/anonymous_key_service.js";

const BACKEND_BASE_URL = import.meta.env.VITE_BACKEND_BASE_URL;
const LLM_CHAT_URL = `${BACKEND_BASE_URL}${import.meta.env.VITE_API_PATH_LLM_CHAT}`;
const CHAT_HISTORY_URL = `${BACKEND_BASE_URL}${import.meta.env.VITE_API_PATH_CHAT_HISTORY}`;
const SCHEDULE_URL = `${BACKEND_BASE_URL}${import.meta.env.VITE_API_PATH_SCHEDULE}`;
// 공통 헤더 빌더 (anonymous key가 없으면 헤더에서 제외)
function buildHeaders() {
  const anonymousKey = getStoredAnonymousKeyHash();
  return {
    "Content-Type": "application/json",
    ...(anonymousKey ? { "Anonymous-Key": anonymousKey } : {}),
  };
}

// 사용자의 일반 채팅 입력을 백엔드로 보내는 함수
export async function sendToLLM(userMessage) {
  console.log("sendToLLM 실행");

  try {
    const response = await fetch(LLM_CHAT_URL, {
      method: "POST",
      headers: buildHeaders(),
      body: JSON.stringify({
        userInput: userMessage,
      }),
    });

    console.log("응답 status:", response.status);

    if (!response.ok) {
      throw new Error(`서버 응답 오류: ${response.status}`);
    }

    const data = await response.json();
    console.log("백엔드 원본 응답:", data);

    return normalizeSchedulerResponse(data);

  } catch (e) {
    console.error("fetch 실패:", e);
    throw e;
  }
}

// 사용자가 버튼을 눌렀을 때 선택값을 백엔드로 보내는 함수
// sessionId: 세션 식별자(Long), userAnswer: "YES" | "NO" | "DELETE" | "RESCHEDULE" | "CANCEL"
export async function sendDecisionToBackend(sessionId, userAnswer) {
  const response = await fetch(LLM_CHAT_URL, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({ sessionId, userAnswer }),
  });

  if (!response.ok) {
    throw new Error(`서버 응답 오류: ${response.status}`);
  }

  const data = await response.json();
  console.log("선택 응답 결과:", data);

  return normalizeSchedulerResponse(data);
}

// 저장된 대화 내역을 백엔드에서 불러오는 함수
export async function fetchChatHistory() {
  const response = await fetch(CHAT_HISTORY_URL, {
    method: "GET",
    headers: buildHeaders(),
  });

  if (!response.ok) {
    throw new Error(`대화 내역 조회 오류: ${response.status}`);
  }

  // 내역 없으면 빈 배열 반환
  return await response.json();
}

// 페이지네이션 대화 내역 조회
// page 0 = 가장 최신 20개, last=true면 더 이상 이전 데이터 없음
// 응답: { content, number, size, numberOfElements, first, last, empty }
export async function fetchChatHistoryPaginated(page = 0) {
  const url = `${CHAT_HISTORY_URL}?page=${page}`;

  const response = await fetch(url, {
    method: "GET",
    headers: buildHeaders(),
  });

  if (!response.ok) {
    throw new Error(`대화 내역 조회 오류: ${response.status}`);
  }

  return await response.json();
}

// 채팅 확인 시트에서 일정 삭제 버튼 클릭 시 호출
export async function deleteSchedule(id) {
  const response = await fetch(`${SCHEDULE_URL}/${id}`, {
    method: "DELETE",
    headers: buildHeaders(),
  });
  if (!response.ok) throw new Error(`일정 삭제 오류: ${response.status}`);
}

// "HH:mm" 형식으로 시간 추출 (ISO 8601 문자열에서)
function extractTime(isoString) {
  if (!isoString) return "";
  return String(isoString).slice(11, 16);
}

// startAt ~ endAt 범위 문자열 생성
function formatTimeRange(startAt, endAt) {
  const start = extractTime(startAt);
  const end = extractTime(endAt);
  if (start && end) return `${start} ~ ${end}`;
  return start;
}

// 백엔드 응답을 프론트에서 쓰기 쉬운 형태로 통일
// ScheduleAlgoResponseDto: { sessionId, status, message, schedule }
function normalizeSchedulerResponse(data) {
  const rawSchedule = data.schedule ?? null;

  return {
    // 사용자에게 보여줄 메시지
    message: data.message ?? "",

    // 알고리즘 상태값
    // 0: 종료
    // 1: 기존 일정을 새 일정으로 대체할지 선택 (WAITING_REPLACE)
    // 2: 기존 일정을 삭제할지 재설정할지 선택 (WAITING_OLD_ACTION)
    // 3: 새 일정을 취소할지 재설정할지 선택 (WAITING_NEW_ACTION)
    // 4: 추천 시간 승인 여부 선택 (WAITING_APPROVE_RECOMMEND)
    status: data.status ?? 0,

    // 시간 누락 시 서버가 파악한 날짜 힌트 (YYYY-MM-DD or null)
    hintDate: data.hintDate ?? null,

    // 대화 세션 식별자 (다음 요청 시 sessionId로 전달)
    sessionId: data.sessionId ?? null,

    // 저장/변경된 일정 (없으면 null)
    schedule: rawSchedule
      ? {
          ...rawSchedule,
          // 렌더러에서 사용할 시간 범위 문자열
          time: formatTimeRange(rawSchedule.startAt, rawSchedule.endAt),
        }
      : null,
  };
}
// status 5/6/7: 사용자가 입력한 시간을 백엔드로 전송
export async function sendTimeToBackend(sessionId, startAt, endAt) {
  const body = { sessionId };
  if (startAt) body.startAt = startAt;
  if (endAt)   body.endAt   = endAt;

  const response = await fetch(`${BACKEND_BASE_URL}/llm/chat/schedule`, {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    // 백엔드가 내려준 사유(예: "시작 시간은 종료 시간보다 빨라야 합니다.")를 사용자에게 보여줄 수 있게 담아요
    const raw = (await response.text().catch(() => "")).trim();
    let message = `서버 응답 오류: ${response.status}`;
    if (raw.startsWith("{")) {
      try { message = JSON.parse(raw).message || message; } catch { /* JSON 파싱 실패 시 기본 메시지 유지 */ }
    } else if (raw && raw.length <= 200 && !raw.startsWith("<")) {
      message = raw;
    }
    throw new Error(message);
  }
  return normalizeSchedulerResponse(await response.json());
}
