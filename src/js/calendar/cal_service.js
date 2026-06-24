// js/calendar/service.js

import { setSchedules } from "./cal_state.js";
import { getStoredAnonymousKeyHash } from "../auth/anonymous_key_service.js";

const SCHEDULE_API_URL = `${import.meta.env.VITE_BACKEND_BASE_URL}${import.meta.env.VITE_API_PATH_SCHEDULE}`;
const REQUEST_KEY = import.meta.env.VITE_API_REQUEST_KEY;

function getDateKey(startAt) {
  if (!startAt) return null;
  return startAt.split("T")[0];
}

function getTime(startAt) {
  if (!startAt) return "";
  return startAt.split("T")[1]?.slice(0, 5) || "";
}

function getTimeRange(startAt, endAt) {
  const start = getTime(startAt);
  const end = getTime(endAt);

  if (start && end) return `${start} ~ ${end}`;
  return start;
}

export function convertServerJsonToScheduleMap(data) {
  const map = {};

  data.forEach((item) => {
    if (!item.startAt) return;

    const dateKey = getDateKey(item.startAt);

    if (!map[dateKey]) {
      map[dateKey] = [];
    }

    map[dateKey].push({
      id: item.id,
      title: item.title || "",
      startAt: item.startAt,
      endAt: item.endAt,
      // 실제 API 응답에는 intent 필드가 없으므로 "schedule"로 기본값 설정
      intent: item.intent || "schedule",
      content: item.content || "",
      time: getTimeRange(item.startAt, item.endAt)
    });
  });

  return map;
}

// 실제 DB에서 해당 유저의 전체 일정을 불러와 상태에 저장
export async function loadSchedulesFromApi() {
  try {
    const anonymousKey = getStoredAnonymousKeyHash();
    const response = await fetch(`${SCHEDULE_API_URL}/user`, {
      headers: {
        "Request-Key": REQUEST_KEY,
        ...(anonymousKey ? { "Anonymous-Key": anonymousKey } : {}),
      },
    });

    if (!response.ok) {
      throw new Error(`서버 응답 오류: ${response.status}`);
    }

    const data = await response.json();
    const scheduleMap = convertServerJsonToScheduleMap(data);

    setSchedules(scheduleMap);
  } catch (error) {
    console.error("일정 불러오기 실패:", error);
    setSchedules({});
  }
}

// --------------------------------------------------
// 직접 일정 CRUD API (사용자가 직접 추가/수정/삭제할 때 사용)
// --------------------------------------------------

// 공통 헤더 빌더 (anonymous key가 없으면 헤더에서 제외)
function buildHeaders() {
  const anonymousKey = getStoredAnonymousKeyHash();
  return {
    "Content-Type": "application/json",
    "Request-Key": REQUEST_KEY,
    ...(anonymousKey ? { "Anonymous-Key": anonymousKey } : {}),
  };
}

// 에러 상태 코드를 문자열로 던져 호출부에서 구분 가능하게 처리
function throwIfNotOk(response) {
  if (!response.ok) throw new Error(String(response.status));
}

// 일정 생성 (POST /schedule)
export async function createScheduleDirectly(payload) {
  const response = await fetch(`${SCHEDULE_API_URL}`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({ ...payload }),
  });
  throwIfNotOk(response);
  return response.json();
}

// 일정 수정 (PUT /schedule/{id}) — id는 일정 식별자
export async function updateScheduleDirectly(id, payload) {
  const response = await fetch(`${SCHEDULE_API_URL}/${id}`, {
    method: "PUT",
    headers: buildHeaders(),
    body: JSON.stringify({ ...payload }),
  });
  throwIfNotOk(response);
  return response.json();
}

// 일정 삭제 (DELETE /schedule/{id}) — id는 일정 식별자
export async function deleteScheduleDirectly(id) {
  const response = await fetch(`${SCHEDULE_API_URL}/${id}`, {
    method: "DELETE",
    headers: buildHeaders(),
  });
  throwIfNotOk(response);
}

// 최신 일정 목록으로 상태 동기화 (충돌 검사 전/후 호출)
export async function refreshSchedules() {
  await loadSchedulesFromApi();
}