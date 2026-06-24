// js/chat/chat_parser.js
// 백엔드 메시지 문자열에서 일정 정보를 추출하는 파싱 유틸

// "PREFIX '제목'(MM월 DD일 HH:mm ~ MM월 DD일 HH:mm)" 형태에서 일정 정보 추출
export function parseScheduleFromMsg(message, prefix) {
  if (!message) return null;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `${escaped} '(.+?)'\\((\\d{2}월 \\d{2}일 \\d{2}:\\d{2}) ~ \\d{2}월 \\d{2}일 (\\d{2}:\\d{2})\\)`
  );
  const m = message.match(re);
  if (!m) return null;
  return { title: m[1], time: `${m[2]} ~ ${m[3]}` };
}

// 추천 메시지에서 제목과 시간 범위를 각각 추출 (메시지 형식에 무관)
export function parseRecommendFromMsg(message) {
  if (!message) return null;
  const titleMatch = message.match(/'(.+?)'/);
  const timeMatch = message.match(/(\d{2}월 \d{2}일 \d{2}:\d{2}) ~ \d{2}월 \d{2}일 (\d{2}:\d{2})/);
  if (!titleMatch || !timeMatch) return null;
  return { title: titleMatch[1], time: `${timeMatch[1]} ~ ${timeMatch[2]}` };
}
