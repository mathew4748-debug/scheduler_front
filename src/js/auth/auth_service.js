// js/auth/auth_service.js
// --------------------------------------------------
// 토스 로그인 서비스 레이어
// appLogin SDK 호출 → 인가코드 획득 → 백엔드 토큰 교환 → 저장
// --------------------------------------------------

import { appLogin } from '@apps-in-toss/web-bridge';
import { getAnonymousKey } from '@apps-in-toss/web-framework';


const BACKEND_BASE_URL = import.meta.env.VITE_BACKEND_BASE_URL;

// 세션 스토리지 키 (브라우저 탭 닫으면 자동 만료)
const ACCESS_TOKEN_KEY = 'scheduler_access_token';

// 토스 로그인 전체 흐름: SDK 호출 → 인가코드 획득 → 백엔드 전달 → 토큰 저장
export async function requestTossLogin() {
  // 토스 앱 인증 화면 호출 (최초 1회만 약관 동의 표시)
  const { authorizationCode, referrer } = await appLogin();

  // 획득한 인가코드와 referrer를 백엔드에 전송해 액세스 토큰 발급
  const accessToken = await sendCodeToBackend(authorizationCode, referrer);

  sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  return accessToken;
}

// 인가코드와 referrer를 백엔드에 POST → 액세스 토큰 반환
async function sendCodeToBackend(authorizationCode, referrer) {
  const response = await fetch(`${BACKEND_BASE_URL}/toss/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      "authorizationCode": authorizationCode,
      "referrer": referrer
    }),
  });

  if (!response.ok) {
    throw new Error(`토큰 발급 실패 (HTTP ${response.status})`);
  }

  const data = await response.json();
  // TODO: 백엔드 응답 구조에 따라 필드명 변경 필요 (예: data.token, data.accessToken 등)
  
  const result = await getAnonymousKey();

  if (!result) {
    console.warn('지원하지 않는 SDK 버전이에요.');
  } else if (result === 'INVALID_CATEGORY') {
    console.error('비게임 카테고리가 아닌 미니앱이에요.');
  } else if (result === 'ERROR') {
    console.error('사용자 키 조회 중 오류가 발생했어요.');
  } else if (result.type === 'HASH') {
    console.log('사용자 키:', result.hash);
  }
  return data.accessToken;
}

// 저장된 액세스 토큰 반환
export function getAccessToken() {
  return sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

// 로그인 여부 확인
export function isLoggedIn() {
  return Boolean(sessionStorage.getItem(ACCESS_TOKEN_KEY));
}

// 로그아웃: 세션 토큰 제거
export function logout() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
}
