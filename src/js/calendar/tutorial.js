// js/calendar/tutorial.js
// 캘린더 페이지 튜토리얼

const CAL_STEPS = [
  {
    targetId: 'calendarToolbar',
    title: '월별로 날짜를 탐색할 수 있어요',
    desc: '화살표로 이전·다음 달로 이동하거나\n오늘 버튼으로 바로 돌아올 수 있어요',
    tooltipDir: 'bottom',
  },
  {
    targetId: 'schedulePanel',
    title: '일정이 없을 땐 직접 추가할 수 있어요',
    desc: '+ 새 일정 만들기 버튼을 눌러\n원하는 날에 일정을 등록해보세요',
    tooltipDir: 'top',
    scrollIntoView: true,
  },
  {
    targetId: 'schedulePanel',
    title: '날짜별 일정을 한눈에 볼 수 있어요',
    desc: '수정·삭제 버튼으로 일정을\n직접 관리할 수 있어요',
    tooltipDir: 'top',
    mockSchedule: true,
  },
];

const STORAGE_KEY = 'calTutorial';

let currentStep = 0;
let overlayEl = null;
let spotlightEl = null;
let tooltipEl = null;

export function startCalendarTutorial() {
  if (localStorage.getItem(STORAGE_KEY) !== 'pending') return;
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
  const step = CAL_STEPS[index];
  const isLast = index === CAL_STEPS.length - 1;

  document.getElementById('tutorialTitle').textContent = step.title;
  document.getElementById('tutorialDesc').textContent = step.desc;
  document.getElementById('tutorialNextBtn').textContent = isLast ? '시작하기' : '다음';

  tooltipEl.classList.remove('arrowDown', 'arrowUp');
  removeMockSchedule();

  if (step.mockSchedule) injectMockSchedule();

  const targetEl = document.getElementById(step.targetId);

  if (step.scrollIntoView) {
    const DURATION = 500;
    const scrollEl = document.documentElement;
    const targetScrollTop = scrollEl.scrollTop + targetEl.getBoundingClientRect().top;
    const pad = 8;

    spotlightEl.style.transition = 'none';
    spotlightEl.style.boxShadow = 'none';
    overlayEl.style.background = 'rgba(0,0,0,0.65)';
    tooltipEl.style.visibility = 'hidden';

    animateScroll(scrollEl, targetScrollTop, DURATION, () => {
      requestAnimationFrame(() => {
        overlayEl.style.background = 'transparent';
        const finalRect = targetEl.getBoundingClientRect();
        spotlightEl.style.top    = `${297 - pad}px`;
        spotlightEl.style.left   = `${finalRect.left - pad}px`;
        spotlightEl.style.width  = `${finalRect.width + pad * 2}px`;
        spotlightEl.style.height = `${targetEl.offsetHeight + pad * 2}px`;
        spotlightEl.style.boxShadow = '0 0 0 9999px rgba(0,0,0,0.65)';
        tooltipEl.style.visibility = 'visible';
        positionTooltip(targetEl, step.tooltipDir);
      });
    });
  } else {
    positionSpotlight(targetEl);
    positionTooltip(targetEl, step.tooltipDir);
  }
}

function animateScroll(el, targetTop, duration, onComplete) {
  const start = el.scrollTop;
  const change = targetTop - start;
  const startTime = performance.now();

  function step(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const ease = 0.5 - Math.cos(progress * Math.PI) / 2;
    el.scrollTop = start + change * ease;
    if (progress < 1) requestAnimationFrame(step);
    else onComplete();
  }
  requestAnimationFrame(step);
}

function positionSpotlight(targetEl) {
  const rect = targetEl.getBoundingClientRect();
  const pad = 8;
  spotlightEl.style.top    = `${rect.top    - pad}px`;
  spotlightEl.style.left   = `${rect.left   - pad}px`;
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

function injectMockSchedule() {
  const list = document.getElementById('scheduleList');
  if (!list) return;
  const emptyState = list.querySelector('.emptyState');
  if (emptyState) emptyState.style.display = 'none';

  const card = document.createElement('div');
  card.className = 'scheduleItem';
  card.id = 'tutorialMockSchedule';
  card.style.borderLeftColor = '#3182F6';
  card.innerHTML = `
    <div class="scheduleTop">
      <div class="scheduleTitleGroup">
        <div class="scheduleTitle">팀 회의</div>
        <div class="scheduleTime" style="color:#3182F6;background:rgba(49,130,246,0.1)">14:00 ~ 15:00</div>
      </div>
      <div class="scheduleActions">
        <button class="actionBtn actionBtnEdit">수정</button>
        <button class="actionBtn actionBtnDelete">삭제</button>
      </div>
    </div>
    <div class="scheduleDesc"></div>
  `;
  list.appendChild(card);
}

function removeMockSchedule() {
  const mock = document.getElementById('tutorialMockSchedule');
  if (!mock) return;
  mock.remove();
  const emptyState = document.querySelector('#scheduleList .emptyState');
  if (emptyState) emptyState.style.display = '';
}

function nextStep() {
  currentStep++;
  if (currentStep >= CAL_STEPS.length) {
    endTutorial();
    return;
  }
  showStep(currentStep);
}

function endTutorial() {
  localStorage.removeItem(STORAGE_KEY);
  removeMockSchedule();
  overlayEl?.remove();
  spotlightEl?.remove();
  tooltipEl?.remove();
  overlayEl = null;
  spotlightEl = null;
  tooltipEl = null;
}
