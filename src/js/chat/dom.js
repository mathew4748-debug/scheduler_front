// js/chat/dom.js
// 메인 채팅 페이지에서 사용하는 DOM 요소를 한곳에 모아둔 파일

export const chatDom = {
  input: document.getElementById("userInput"),
  sendButton: document.getElementById("sendButton"),
  chat: document.getElementById("chat"),     // 스크롤 영역
  list: document.getElementById("chatList"), // 메시지가 쌓이는 목록
};
