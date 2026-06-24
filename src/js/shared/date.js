// js/shared/date.js
// --------------------------------------------------
// 날짜 관련 공통 유틸 함수
// 여러 페이지에서 재사용 가능하도록 shared 폴더에 둔다.
// --------------------------------------------------

// Date 객체를 "YYYY-MM-DD" 문자열로 변환
export function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// "YYYY-MM-DD" 형식을 "2026년 4월 21일" 형태로 변환
export function formatKoreanDate(dateKey) {
  const [year, month, day] = dateKey.split("-");
  return `${year}년 ${Number(month)}월 ${Number(day)}일`;
}