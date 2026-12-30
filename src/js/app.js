// js/app.js
// --------------------------------------------------
// 단일 페이지 앱 진입점
// 인증 초기화, 탭 전환, 각 페이지 초기화 조율
// --------------------------------------------------

import { initSentry } from "./shared/sentry.js";
import { initAnonymousKey } from "./auth/anonymous_key_service.js";
import { showToast } from "./shared/toast.js";
import { initChat } from "./main.js";
import { graniteEvent, TossAds, closeView } from "@apps-in-toss/web-framework";
import { initInterstitialAd } from "./shared/interstitial_ad.js";
import { trackBannerImpression } from "./shared/analytics.js";

initSentry();

let calendarInitialized = false;
let removeBackListener = null;

// 페이지별 뒤로가기 동작:
// chat   → 리스너 없음 (플랫폼 기본 동작: 앱 종료)
// calendar → 채팅 페이지로
// policy → 캘린더 페이지로
function updateBackHandler(page) {
  if (removeBackListener) {
    removeBackListener();
    removeBackListener = null;
  }
  if (page === "chat") {
    removeBackListener = graniteEvent.addEventListener("backEvent", {
      onEvent: () => showExitConfirm(),
      onError: (err) => console.error(err),
    });
  } else if (page === "calendar") {
    removeBackListener = graniteEvent.addEventListener("backEvent", {
      onEvent: () => showPage("chat"),
    });
  } else if (page === "policy") {
    removeBackListener = graniteEvent.addEventListener("backEvent", {
      onEvent: () => showPage("calendar"),
    });
  }
}

function showPage(page) {
  document.getElementById("chatPage").classList.toggle("page-hidden", page !== "chat");
  document.getElementById("calendarPage").classList.toggle("page-hidden", page !== "calendar");
  document.getElementById("policyPage").classList.toggle("page-hidden", page !== "policy");
  document.getElementById("tabBar").classList.toggle("page-hidden", page === "policy");
  document.getElementById("tabChat").classList.toggle("active", page === "chat");
  document.getElementById("tabCalendar").classList.toggle("active", page === "calendar");
  document.body.classList.toggle("chat-active", page === "chat");
  document.getElementById("chatAdBanner").style.display = page === "chat" ? "" : "none";
  if (page === "policy") window.scrollTo(0, 0);
  updateBackHandler(page);
}

function showExitConfirm() {
  const overlay = document.getElementById("exitConfirmOverlay");
  overlay.classList.remove("hidden");

  document.getElementById("exitCancelBtn").onclick = () => {
    overlay.classList.add("hidden");
  };
  document.getElementById("exitConfirmBtn").onclick = () => {
    overlay.classList.add("hidden");
    closeView();
  };
}

function initChatAdBanner() {
  if (!TossAds.initialize.isSupported()) return;
  const container = document.getElementById("chatAdBanner");
  TossAds.initialize({
    callbacks: {
      onInitialized: () => {
        TossAds.attachBanner("ait.v2.live.c70c42d2f1e4403e", container, {
          theme: "auto",
          tone: "blackAndWhite",
          variant: "expanded",
          callbacks: {
            onAdImpression: () => trackBannerImpression("chat"),
            onNoFill: () => { container.style.display = "none"; },
            onAdFailedToRender: () => { container.style.display = "none"; },
          },
        });
      },
      onInitializationFailed: () => { container.style.display = "none"; },
    },
  });
}

async function onCalendarTab() {
  showPage("calendar");
  if (!calendarInitialized) {
    calendarInitialized = true;
    const { initCalendar } = await import("./calendar-page.js");
    await initCalendar();
  } else {
    // 채팅에서 추가·변경한 일정을 반영
    const { refreshCalendar } = await import("./calendar-page.js");
    await refreshCalendar();
  }
}

async function init() {
  let isNewUser = false;
  try {
    const result = await initAnonymousKey();
    isNewUser = result.isNewUser;
  } catch (error) {
    console.error("Anonymous Key 초기화 실패:", error);
    showToast("서비스 연결에 실패했어요. 앱은 계속 사용할 수 있어요.");
  }

  initInterstitialAd();
  initChatAdBanner();
  showPage("chat");
  await initChat(isNewUser);

  document.getElementById("tabChat").addEventListener("click", () => showPage("chat"));
  document.getElementById("tabCalendar").addEventListener("click", onCalendarTab);
  document.addEventListener("click", (e) => {
    if (e.target.closest(".policyAnchor")) {
      e.preventDefault();
      showPage("policy");
    }
  });
}

init();
