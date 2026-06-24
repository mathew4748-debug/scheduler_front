// 토스 TDS 기반 이벤트 색상 팔레트 (6색)
const TOSS_PALETTE = [
  { hex: '#3182F6', label: '파랑' },
  { hex: '#05C072', label: '초록' },
  { hex: '#FF7B00', label: '주황' },
  { hex: '#8B5CF6', label: '보라' },
  { hex: '#F04452', label: '빨강' },
  { hex: '#00BCD4', label: '청록' },
];

// localStorage에 색상 맵을 저장하는 키
const COLOR_STORAGE_KEY = 'scheduleColors';

function loadColorMap() {
  try {
    return JSON.parse(localStorage.getItem(COLOR_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

// 사용자가 선택한 색상을 localStorage에 저장
export function setEventColor(id, hex) {
  const map = loadColorMap();
  map[String(id)] = hex;
  localStorage.setItem(COLOR_STORAGE_KEY, JSON.stringify(map));
}

// 일정 색상 반환 (저장된 색상 없으면 팔레트 순환 폴백)
export function getEventColor(id) {
  const map = loadColorMap();
  if (map[String(id)]) return map[String(id)];
  const palette = TOSS_PALETTE.map(c => c.hex);
  return palette[Math.abs(id ?? 0) % palette.length];
}

// 색상 피커 UI에 사용할 팔레트 목록 반환
export function getPaletteColors() {
  return TOSS_PALETTE;
}

export function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
