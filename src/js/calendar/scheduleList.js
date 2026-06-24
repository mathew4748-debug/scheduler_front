// js/calendar/scheduleList.js
// --------------------------------------------------
// 선택한 날짜의 일정 목록을 렌더링한다.
// onEdit / onDelete 콜백을 통해 수정·삭제 이벤트를 상위로 전달한다.
// --------------------------------------------------

import { formatKoreanDate } from "../shared/date.js";
import { escapeHtml } from "../shared/html.js";
import { getEventColor, hexToRgba } from "../shared/event_color.js";

/**
 * @param {object}   dom            - DOM 참조 모음 (selectedDateTitle, scheduleList)
 * @param {string}   dateKey        - 선택된 날짜 키 (YYYY-MM-DD)
 * @param {object}   schedules      - 전체 일정 맵
 * @param {object}   [callbacks]    - { onEdit, onDelete } 콜백
 */
export function renderScheduleList(dom, dateKey, schedules, { onEdit, onDelete, onAdd } = {}) {
  dom.selectedDateTitle.textContent = `${formatKoreanDate(dateKey)} 일정`;
  dom.scheduleList.innerHTML = "";

  const daySchedule = (schedules[dateKey] || []).slice().sort((a, b) => {
    if (!a.startAt) return 1;
    if (!b.startAt) return -1;
    return a.startAt.localeCompare(b.startAt);
  });

  // 일정이 없을 때 빈 상태 표시
  if (daySchedule.length === 0) {
    const empty = document.createElement("div");
    empty.className = "emptyState";

    const icon = document.createElement("div");
    icon.className = "emptyIcon";
    icon.innerHTML = `<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`;

    const text = document.createElement("p");
    text.className = "emptyText";
    text.textContent = "이 날은 일정이 없어요";

    empty.appendChild(icon);
    empty.appendChild(text);

    if (onAdd) {
      const addBtn = document.createElement("button");
      addBtn.className = "emptyAddBtn";
      addBtn.textContent = "+ 새 일정 만들기";
      addBtn.addEventListener("click", onAdd);
      empty.appendChild(addBtn);
    }

    dom.scheduleList.appendChild(empty);
    return;
  }

  daySchedule.forEach((item) => {
    const color = getEventColor(item.id);

    const card = document.createElement("div");
    card.className = "scheduleItem";
    card.style.borderLeftColor = color;

    if (item.intent === "schedule") {
      // 상단 행: 제목+시간 묶음 | 수정/삭제 버튼
      const top = document.createElement("div");
      top.className = "scheduleTop";

      // 제목과 시간을 세로로 묶는 그룹
      const titleGroup = document.createElement("div");
      titleGroup.className = "scheduleTitleGroup";
      titleGroup.innerHTML = `
        <div class="scheduleTitle">${escapeHtml(item.title)}</div>
        <div class="scheduleTime">${escapeHtml(item.time)}</div>
      `;

      const timeEl = titleGroup.querySelector(".scheduleTime");
      if (timeEl) {
        timeEl.style.color = color;
        timeEl.style.background = hexToRgba(color, 0.1);
      }

      // 수정·삭제 버튼 영역
      const actions = document.createElement("div");
      actions.className = "scheduleActions";

      const editBtn = document.createElement("button");
      editBtn.className = "actionBtn actionBtnEdit";
      editBtn.textContent = "수정";
      editBtn.addEventListener("click", () => onEdit && onEdit(item));

      const deleteBtn = document.createElement("button");
      deleteBtn.className = "actionBtn actionBtnDelete";
      deleteBtn.textContent = "삭제";
      deleteBtn.addEventListener("click", () => onDelete && onDelete(item));

      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);

      top.appendChild(titleGroup);
      top.appendChild(actions);

      // 내용 영역
      const desc = document.createElement("div");
      desc.className = "scheduleDesc";
      desc.textContent = item.content || "";

      card.appendChild(top);
      card.appendChild(desc);
    } else {
      // intent가 schedule이 아닌 항목은 내용만 표시
      const desc = document.createElement("div");
      desc.className = "scheduleDesc";
      desc.textContent = item.content || "";
      card.appendChild(desc);
    }

    dom.scheduleList.appendChild(card);
  });
}
