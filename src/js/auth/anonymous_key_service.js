// js/auth/anonymous_key_service.js
// --------------------------------------------------
// 토스 Anonymous Key 발급 및 백엔드 등록
// SDK로 hash 획득 → 백엔드 POST → 세션 저장
// --------------------------------------------------

import { getAnonymousKey } from '@apps-in-toss/web-framework';

// 백엔드 기본 URL (환경변수)
const BACKEND_BASE_URL = import.meta.env.VITE_BACKEND_BASE_URL;

// Anonymous Key 등록 엔드포인트
const ANONYMOUS_KEY_ENDPOINT = `${BACKEND_BASE_URL}${import.meta.env.VITE_API_PATH_USER_LOGIN}`;

// 세션 스토리지 키 (탭 닫으면 자동 만료)
const ANON_KEY_STORAGE_KEY = 'scheduler_anon_key_hash';

// SDK를 통해 anonymous key hash 획득
// 'ERROR'는 QR 진입 직후 SDK 미준비 등 일시적 오류 — 최대 3회 재시도
async function fetchAnonymousKeyHash() {
  const MAX_ATTEMPTS = 3;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const result = await getAnonymousKey();

    if (!result) throw new Error('지원하지 않는 SDK 버전이에요.');
    if (result === 'INVALID_CATEGORY') throw new Error('비게임 카테고리가 아닌 미니앱이에요.');
    if (result.type === 'HASH') return result.hash;

    // 'ERROR': 일시적 오류 — 마지막 시도가 아니면 잠시 후 재시도
    if (attempt < MAX_ATTEMPTS - 1) {
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      continue;
    }
  }

  throw new Error('사용자 키 조회 중 오류가 발생했어요.');
}

// anonymous key hash를 백엔드에 POST 등록
async function registerAnonymousKey(anonymousKey) {
  const response = await fetch(ANONYMOUS_KEY_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ "anonymousKey": anonymousKey }),  //anonymousKey
  });

  if (!response.ok && response.status !== 409) {
    throw new Error(`Anonymous Key 등록 실패 (HTTP ${response.status})`);
  }

  // 빈 바디 또는 비JSON 응답을 안전하게 처리
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// 앱 진입 시 호출: SDK hash 획득 → 백엔드 등록 → 세션 저장 → hash 반환
export async function initAnonymousKey() {
  const hash = await fetchAnonymousKeyHash();
  const data = await registerAnonymousKey(hash);
  sessionStorage.setItem(ANON_KEY_STORAGE_KEY, hash);
  return { hash, isNewUser: data?.newUser ?? false };
}

// 현재 세션에 저장된 anonymous key hash 반환
export function getStoredAnonymousKeyHash() {
  return sessionStorage.getItem(ANON_KEY_STORAGE_KEY);
}
