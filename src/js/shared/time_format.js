// js/shared/time_format.js
// 날짜·시간 문자열 포맷 변환 유틸

// "05월 30일 09:00 ~ 11:00" → "5월 30일 오전 9시부터 11시까지"
export function formatKoreanTimeRange(timeStr) {
  const parts = timeStr.split(" ~ ");
  if (parts.length !== 2) return timeStr;

  const startParts = parts[0].trim().split(" "); // ["05월", "30일", "09:00"]
  if (startParts.length < 3) return timeStr;

  const monthNum = parseInt(startParts[0]);
  const dayNum = parseInt(startParts[1]);
  const [startH, startM] = startParts[2].split(":").map(Number);
  const [endH, endM] = parts[1].trim().split(":").map(Number);

  const ampm = startH < 12 ? "오전" : "오후";
  const displayStartH = startH > 12 ? startH - 12 : startH;
  const startTime = startM > 0 ? `${displayStartH}시 ${startM}분` : `${displayStartH}시`;

  const crossesNoon = (endH >= 12) !== (startH >= 12);
  const displayEndH = endH > 12 ? endH - 12 : endH;
  const endTimeSuffix = endM > 0 ? `${displayEndH}시 ${endM}분` : `${displayEndH}시`;
  const endTime = crossesNoon
    ? `${endH < 12 ? "오전" : "오후"} ${endTimeSuffix}`
    : endTimeSuffix;

  return `${monthNum}월 ${dayNum}일 ${ampm} ${startTime}부터 ${endTime}까지`;
}

// 시간 피커 select 옵션 초기화 (hour: 0~23, minute: 0/30)
export function initTimePickerOptions(hourSelects, minuteSelects) {
  hourSelects.forEach(sel => {
    sel.innerHTML = '';
    for (let h = 0; h < 24; h++) {
      const opt = document.createElement('option');
      opt.value = String(h).padStart(2, '0');
      opt.textContent = `${h}시`;
      sel.appendChild(opt);
    }
    sel.value = '09';
  });
  minuteSelects.forEach(sel => {
    sel.innerHTML = '';
    ['00', '30'].forEach(m => {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = `${m}분`;
      sel.appendChild(opt);
    });
  });
}

// date input + hour/minute select → "YYYY-MM-DDTHH:mm:ss" (ISO local)
export function buildApiDateTime(dateInput, hourSel, minuteSel) {
  const date = dateInput.value;
  const hour = hourSel.value;
  const minute = minuteSel.value;
  if (!date || !hour || !minute) return null;
  return `${date}T${hour}:${minute}:00`;
}

// "2026-05-12" → "2026년 5월 12일 화요일"
export function formatDateLabel(dateKey) {
  const date = new Date(dateKey + "T00:00:00");
  return date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  });
}
