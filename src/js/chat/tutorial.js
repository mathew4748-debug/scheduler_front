// js/chat/tutorial.js
// 채팅 페이지 첫 방문 튜토리얼

import { getPaletteColors } from '../shared/event_color.js';

const STEPS = [
  {
    targetId: 'inputArea',
    title: '일정을 말로 입력해요',
    desc: '여기에 원하는 일정을 자유롭게 입력하면\nAI가 자동으로 등록해 드려요',
    tooltipDir: 'top',
  },
  {
    targetId: null,
    title: '일정이 등록되면 이 화면이 나와요',
    desc: '색상을 골라서 일정 카드를 꾸밀 수 있어요',
    tooltipDir: 'top',
    mock: 'confirmSheet',
  },
  {
    targetId: 'tabCalendar',
    title: '등록한 일정은 여기서 확인해요',
    desc: '캘린더 탭에서 날짜별 일정을\n한눈에 볼 수 있어요',
    tooltipDir: 'top',
  },
];

let currentStep = 0;
let overlayEl = null;
let spotlightEl = null;
let tooltipEl = null;

export function startTutorial() {
  currentStep = 0;
  buildDOM();
  showStep(0);
}

function buildDOM() {
  overlayEl = document.createElement('div');
  overlayEl.id = 'tutorialOverlay';
  document.body.appendChild(overlayEl);

  spotlightEl = document.createElement('div');
  spotlightEl.id = 'tutorialSpotlight';
  document.body.appendChild(spotlightEl);

  tooltipEl = document.createElement('div');
  tooltipEl.id = 'tutorialTooltip';
  tooltipEl.innerHTML = `
    <strong id="tutorialTitle"></strong>
    <p id="tutorialDesc"></p>
    <div class="tutorialActions">
      <button id="tutorialSkipBtn">건너뛰기</button>
      <button id="tutorialNextBtn">다음</button>
    </div>
  `;
  document.body.appendChild(tooltipEl);

  document.getElementById('tutorialSkipBtn').addEventListener('click', endTutorial);
  document.getElementById('tutorialNextBtn').addEventListener('click', nextStep);
}

function showStep(index) {
  const step = STEPS[index];

  document.getElementById('tutorialTitle').textContent = step.title;
  document.getElementById('tutorialDesc').textContent = step.desc;
  document.getElementById('tutorialNextBtn').textContent = '다음';

  tooltipEl.classList.remove('arrowDown', 'arrowUp');
  hideMockSheet();

  if (step.mock === 'confirmSheet') {
    spotlightEl.style.display = 'none';
    overlayEl.style.background = 'rgba(0,0,0,0.65)';
    showMockConfirmSheet();
    requestAnimationFrame(() => positionTooltipAboveSheet());
  } else {
    overlayEl.style.background = 'transparent';
    spotlightEl.style.display = 'block';
    const targetEl = document.getElementById(step.targetId);
    positionSpotlight(targetEl);
    positionTooltip(targetEl, step.tooltipDir);
  }
}

function positionSpotlight(targetEl) {
  const rect = targetEl.getBoundingClientRect();
  const pad = 8;
  spotlightEl.style.top    = `${rect.top  - pad}px`;
  spotlightEl.style.left   = `${rect.left - pad}px`;
  spotlightEl.style.width  = `${rect.width  + pad * 2}px`;
  spotlightEl.style.height = `${rect.height + pad * 2}px`;
}

function positionTooltip(targetEl, dir) {
  const rect = targetEl.getBoundingClientRect();
  const GAP = 16;
  const ARROW_H = 10;
  const SIDE = 16;

  tooltipEl.style.left  = `${SIDE}px`;
  tooltipEl.style.right = `${SIDE}px`;

  if (dir === 'top') {
    tooltipEl.classList.add('arrowDown');
    tooltipEl.style.top = '-9999px';
    const th = tooltipEl.getBoundingClientRect().height;
    tooltipEl.style.top = `${rect.top - th - ARROW_H - GAP}px`;
  } else {
    tooltipEl.classList.add('arrowUp');
    tooltipEl.style.top = `${rect.bottom + ARROW_H + GAP}px`;
  }
}

function positionTooltipAboveSheet() {
  const sheetEl = document.getElementById('chatConfirmSheet');
  const sheetFinalTop = window.innerHeight - sheetEl.offsetHeight;
  const SIDE = 16;
  const GAP = 16;
  const ARROW_H = 10;

  tooltipEl.classList.add('arrowDown');
  tooltipEl.style.left  = `${SIDE}px`;
  tooltipEl.style.right = `${SIDE}px`;
  tooltipEl.style.top   = '-9999px';
  const th = tooltipEl.getBoundingClientRect().height;
  tooltipEl.style.top = `${sheetFinalTop - th - ARROW_H - GAP}px`;
}

function showMockConfirmSheet() {
  document.getElementById('chatConfirmTitle').textContent = '일정이 추가됐어요';

  const confirmInfo = document.getElementById('chatConfirmInfo');
  confirmInfo.innerHTML = '';
  const titleEl = document.createElement('div');
  titleEl.className = 'confirmTitle';
  titleEl.textContent = '새 일정 · 팀 회의';
  const timeEl = document.createElement('div');
  timeEl.className = 'confirmTime';
  timeEl.textContent = '14:00 ~ 15:00';
  confirmInfo.appendChild(titleEl);
  confirmInfo.appendChild(timeEl);

  const palette = getPaletteColors();
  const colorPicker = document.getElementById('chatColorPicker');
  colorPicker.innerHTML = '';
  palette.forEach(({ hex, label }, i) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'colorSwatch' + (i === 0 ? ' selected' : '');
    swatch.style.background = hex;
    swatch.setAttribute('aria-label', label);
    colorPicker.appendChild(swatch);
  });

  document.getElementById('chatConfirmSheet').classList.remove('hidden');
  document.getElementById('chatConfirmSheet').classList.add('tutorialMock');
}

function hideMockSheet() {
  const sheet = document.getElementById('chatConfirmSheet');
  sheet.classList.add('hidden');
  sheet.classList.remove('tutorialMock');
}

function nextStep() {
  currentStep++;
  if (currentStep >= STEPS.length) {
    localStorage.setItem('calTutorial', 'pending');
    endTutorial();
    return;
  }
  showStep(currentStep);
}

function endTutorial() {
  hideMockSheet();
  overlayEl?.remove();
  spotlightEl?.remove();
  tooltipEl?.remove();
  overlayEl = null;
  spotlightEl = null;
  tooltipEl = null;
}
