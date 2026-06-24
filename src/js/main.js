// js/main.js
// --------------------------------------------------
// 메인 채팅 페이지의 진입점(entry point)
// 이 파일은 직접 UI를 만들거나 API를 호출하지 않고,
// chat 폴더 안의 기능들을 "조립"만 한다.
// --------------------------------------------------

import { chatDom } from "./chat/dom.js";
import {
  initChatPage,
  renderHistoryPage,
  showAllHistoryLoadedBadge,
} from "./chat/chat_renderer.js";
import { bindChatEvents } from "./chat/chat_input.js";
import { fetchChatHistoryPaginated } from "./chat/chat_service.js";
import { startTutorial } from "./chat/tutorial.js";

// 채팅창 상단에서 이 거리(px) 이내로 스크롤하면 이전 내역 로드
// delta(한 페이지 삽입 높이 ≈ 400~600px)보다 작게 잡아야 cascade가 안 생김
// → 보정 후 scrollTop = scrollBefore + delta > THRESHOLD → 재트리거 없음
const SCROLL_LOAD_THRESHOLD = 400;

// 로드 후 이 거리(px) 이상 내려가야 다음 로드 허용 (hysteresis)
// LOAD_THRESHOLD보다 충분히 크게 잡아야 yo-yo 방지 효과가 있음
const SCROLL_RESET_THRESHOLD = 800;

// 로드 완료 후 최소 이 시간(ms)이 지나야 다음 로드 허용
// 극단적인 스크롤 속도에서 delta < THRESHOLD인 엣지 케이스 보호
const LOAD_COOLDOWN_MS = 500;
let lastLoadCompletedAt = 0;

// hysteresis 플래그 — 로드 후 RESET_THRESHOLD 이상 내려가야 true로 복귀
let canLoadMore = true;

// 페이지네이션 상태 관리
const paginationState = {
  currentPage: 0,  // 현재까지 로드된 페이지 번호
  isLast: false,   // 더 이상 이전 내역이 없으면 true
  isLoading: false, // 요청 중복 방지 플래그
};

// iOS 소프트 키보드 높이 감지 → --keyboard-h 갱신 + 탭 바 숨기기
function initKeyboardDetection() {
  const vv = window.visualViewport;
  if (!vv) return;

  const update = () => {
    const offset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty("--keyboard-h", `${offset}px`);
    document.body.classList.toggle("keyboard-open", offset > 100);
  };

  vv.addEventListener("resize", update);
  vv.addEventListener("scroll", update);
}

// 채팅 앱 본체 실행 (로그인 완료 후 호출)
async function startApp(isNewUser = false) {
  // 채팅 영역 초기화
  initChatPage(chatDom);

  // 버튼·입력·메뉴 이벤트 연결
  bindChatEvents(chatDom);

  // iOS 키보드 대응
  initKeyboardDetection();

  // 가장 최신 대화 내역 로드 (page 0)
  await loadInitialHistory();

  // 스크롤 상단 도달 시 이전 내역 추가 로드 + FAB 연동
  chatDom.chat.addEventListener("scroll", handleChatScroll);

  // FAB 클릭 시 맨 아래로 스크롤
  document.getElementById("scrollToBottomBtn")?.addEventListener("click", () => {
    chatDom.chat.scrollTo({ top: chatDom.chat.scrollHeight, behavior: "smooth" });
  });

  // 채팅 영역 클릭 시 키보드 숨기기
  chatDom.chat.addEventListener("click", () => {
    if (document.activeElement === chatDom.input) {
      chatDom.input.blur();
    }
  });

  // 튜토리얼 (첫 방문 유저일 때만 실행)
  if (isNewUser) startTutorial();
}

// 초기 페이지(page 0 = 가장 최신) 로드
async function loadInitialHistory() {
  try {
    const result = await fetchChatHistoryPaginated(0);

    paginationState.currentPage = result.number;
    paginationState.isLast = result.last;

    if (!result.empty) {
      renderHistoryPage(chatDom, result.content, false);
    }

    // 첫 페이지가 마지막이면 처음부터 다 불러온 것
    if (result.last) {
      showAllHistoryLoadedBadge(chatDom);
    }

    // 최신 메시지가 보이도록 스크롤을 맨 아래로
    chatDom.chat.scrollTop = chatDom.chat.scrollHeight;
  } catch (error) {
    console.error("초기 대화 내역 불러오기 실패:", error);
  }
}

// 이전 내역 페이지 로드 (스크롤 상단 도달 시)
//
// 핵심 원칙:
//  - await 완료 후 스냅샷을 찍어 DOM 변경 전/후 scrollHeight 차이로 scrollTop 보정
//  - 보정 덕분에 cascade 방지: 새 메시지 삽입 후 scrollTop이 맨 위에서 멀어짐
async function loadPreviousHistory() {
  if (paginationState.isLast || paginationState.isLoading) return;
  paginationState.isLoading = true;

  const chat = chatDom.chat;

  try {
    const nextPage = paginationState.currentPage + 1;
    const result = await fetchChatHistoryPaginated(nextPage);

    // await 완료 후 스냅샷 — DOM 변경 직전에 찍어야 정확함
    const scrollBefore = chat.scrollTop;
    const heightBefore = chat.scrollHeight;

    if (!result.empty) renderHistoryPage(chatDom, result.content, true);
    if (result.last) showAllHistoryLoadedBadge(chatDom);

    // 삽입된 높이만큼 scrollTop을 보정
    // 보정 후 scrollTop > THRESHOLD 이므로 cascade 없음
    chat.scrollTop = scrollBefore + (chat.scrollHeight - heightBefore);
    lastLoadCompletedAt = Date.now();

    paginationState.currentPage = result.number;
    paginationState.isLast = result.last;

  } catch (error) {
    console.error("이전 대화 내역 불러오기 실패:", error);
  } finally {
    paginationState.isLoading = false;
  }
}

// 스크롤 이벤트 핸들러 — 상단 임계값 이내 도달 시 이전 내역 로드 + FAB 표시
function handleChatScroll() {
  const scrollTop = chatDom.chat.scrollTop;

  // hysteresis: 로드 후 충분히 내려가야 다음 로드 허용
  if (!canLoadMore && scrollTop > SCROLL_RESET_THRESHOLD) {
    canLoadMore = true;
  }

  if (canLoadMore
      && scrollTop < SCROLL_LOAD_THRESHOLD
      && Date.now() - lastLoadCompletedAt > LOAD_COOLDOWN_MS) {
    canLoadMore = false;
    loadPreviousHistory();
  }

  const chat = chatDom.chat;
  const isNearBottom = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 80;
  document.getElementById("scrollToBottomBtn")?.classList.toggle("visible", !isNearBottom);
}

export async function initChat(isNewUser = false) {
  await startApp(isNewUser);
}