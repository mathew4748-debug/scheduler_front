// 화면 상단에 3초짜리 토스트 메시지를 띄운다
export function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'appToast';
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('appToast--hide');
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
  }, 3000);
}
