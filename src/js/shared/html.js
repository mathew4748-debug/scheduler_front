// js/shared/html.js
// --------------------------------------------------
// HTML escape 유틸
// 외부 데이터나 사용자 입력을 innerHTML에 넣을 때 사용
// --------------------------------------------------

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}