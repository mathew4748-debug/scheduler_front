import { loadFullScreenAd, showFullScreenAd } from "@apps-in-toss/web-framework";

const AD_GROUP_ID = "ait.v2.live.45a3b4ef9b2c4ae9";
const STORAGE_KEY = "aiSchedulerAdCount";
const TRIGGER_COUNT = 5;

let adLoaded = false;

function getCount() {
  return parseInt(localStorage.getItem(STORAGE_KEY) || "0", 10);
}

function setCount(n) {
  localStorage.setItem(STORAGE_KEY, String(n));
}

function loadAd() {
  adLoaded = false;
  loadFullScreenAd({
    options: { adGroupId: AD_GROUP_ID },
    onEvent: (data) => {
      if (data.type === "loaded") adLoaded = true;
    },
    onError: () => {},
  });
}

export function initInterstitialAd() {
  loadAd();
}

export function onConversationEnded() {
  const next = getCount() + 1;
  if (next >= TRIGGER_COUNT) {
    setCount(0);
    if (!adLoaded) {
      loadAd();
      return;
    }
    showFullScreenAd({
      options: { adGroupId: AD_GROUP_ID },
      onEvent: (data) => {
        if (data.type === "dismissed" || data.type === "failedToShow") {
          loadAd();
        }
      },
      onError: () => { loadAd(); },
    });
  } else {
    setCount(next);
  }
}
