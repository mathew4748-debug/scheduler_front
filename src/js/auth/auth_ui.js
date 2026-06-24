// js/auth/auth_ui.js
// --------------------------------------------------
// 토스 TDS 스타일 로그인 화면 렌더링 및 이벤트 처리
// --------------------------------------------------

import { requestTossLogin } from './auth_service.js';

// 로그인 CSS를 동적으로 삽입 (중복 방지)
function injectLoginStyles() {
  if (document.getElementById('loginStylesheet')) return;
  const link = document.createElement('link');
  link.id = 'loginStylesheet';
  link.rel = 'stylesheet';
  link.href = '/src/css/login.css';
  document.head.appendChild(link);
}

// 로그인 화면 오버레이를 DOM에 주입하고 표시
export function showLoginScreen(onLoginSuccess) {
  injectLoginStyles();
  const overlay = buildLoginOverlay(onLoginSuccess);
  document.body.appendChild(overlay);
  // 트랜지션이 적용되도록 다음 프레임에서 visible 클래스 추가
  requestAnimationFrame(() => overlay.classList.add('login-visible'));
}

// 로그인 화면 오버레이 제거 (페이드아웃 후 DOM에서 삭제)
export function hideLoginScreen() {
  const overlay = document.getElementById('loginOverlay');
  if (!overlay) return;
  overlay.classList.remove('login-visible');
  overlay.addEventListener('transitionend', () => overlay.remove(), { once: true });
}

// 로그인 오버레이 전체 DOM 생성
function buildLoginOverlay(onLoginSuccess) {
  const overlay = document.createElement('div');
  overlay.id = 'loginOverlay';

  overlay.innerHTML = `
    <div class="loginContainer">

      <!-- 상단: 앱 아이콘 / 이름 / 설명 -->
      <div class="loginTopSection">
        <div class="loginAppIcon">
          <img src="/public/logo.png" alt="AI Scheduler 로고" class="loginAppIconImg" />
        </div>
        <h1 class="loginAppName">AI Scheduler</h1>
        <p class="loginAppDesc">일정을 말하면 자동으로 관리해드려요</p>
      </div>

      <!-- 중간: 서비스 안내 -->
      <div class="loginInfoSection">
        <div class="loginInfoItem">
          <div class="loginInfoBadge" aria-hidden="true">✓</div>
          <div class="loginInfoContent">
            <strong>AI 기반 자동 일정 등록</strong>
            <span>대화 내용을 분석해 캘린더에 바로 저장해요</span>
          </div>
        </div>
        <div class="loginInfoItem">
          <div class="loginInfoBadge" aria-hidden="true">✓</div>
          <div class="loginInfoContent">
            <strong>토스 인증으로 간편 로그인</strong>
            <span>별도 회원가입 없이 토스 계정으로 시작해요</span>
          </div>
        </div>
      </div>

      <!-- 하단: 로그인 버튼 + 약관 안내 -->
      <div class="loginBottomSection">
        <button id="tossLoginBtn" class="tossLoginButton" type="button" aria-label="토스로 로그인">
          ${renderTossLogoSvg()}
          <span class="tossLoginBtnText">토스로 로그인</span>
        </button>
        <p class="loginPolicyNotice">
          로그인 시 <a href="#" class="policyAnchor">서비스 이용약관</a> 및
          <a href="#" class="policyAnchor">개인정보처리방침</a>에 동의한 것으로 간주해요
        </p>
      </div>

    </div>
  `;

  const loginBtn = overlay.querySelector('#tossLoginBtn');
  loginBtn.addEventListener('click', () => handleLoginButtonClick(loginBtn, onLoginSuccess));

  return overlay;
}

// 로그인 버튼 클릭 처리 (로딩 상태 관리 포함)
async function handleLoginButtonClick(button, onLoginSuccess) {
  if (button.disabled) return;

  button.disabled = true;
  button.classList.add('tossLoginButton--loading');

  // 기존 에러 메시지 제거
  const prevError = document.querySelector('.loginErrorMsg');
  if (prevError) prevError.remove();

  try {
    await requestTossLogin();
    hideLoginScreen();
    onLoginSuccess();
  } catch (error) {
    console.error('토스 로그인 실패:', error);
    renderLoginError(button);
    button.disabled = false;
    button.classList.remove('tossLoginButton--loading');
  }
}

// 에러 메시지 버튼 아래에 삽입 후 3초 뒤 자동 제거
function renderLoginError(button) {
  const errorEl = document.createElement('p');
  errorEl.className = 'loginErrorMsg';
  errorEl.setAttribute('role', 'alert');
  errorEl.textContent = '로그인에 실패했어요. 잠시 후 다시 시도해주세요.';
  button.insertAdjacentElement('afterend', errorEl);
  setTimeout(() => errorEl.remove(), 3000);
}

// 앱 아이콘 SVG (캘린더 + 체크마크 모양)
function renderAppIconSvg() {
  return `
    <svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="80" height="80" rx="22" fill="#3182F6"/>
      <rect x="18" y="24" width="44" height="36" rx="6" stroke="white" stroke-width="2.5" fill="none"/>
      <line x1="18" y1="34" x2="62" y2="34" stroke="white" stroke-width="2.5"/>
      <line x1="29" y1="18" x2="29" y2="30" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="51" y1="18" x2="51" y2="30" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M30 48l6 6 14-12" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

// 토스 로그인 버튼 내부 로고 SVG (흰색 T 아이콘)
function renderTossLogoSvg() {
  return `
    <svg class="tossLogoMark" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="rgba(255,255,255,0.2)"/>
      <path d="M9 10h10M14 10v9" stroke="white" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `;
}
