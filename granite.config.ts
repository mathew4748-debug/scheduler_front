import { defineConfig } from "@apps-in-toss/web-framework/config";

export default defineConfig({
  appName: "scheduler",
  brand: {
    displayName: "AI 비서 캘리", // 화면에 노출될 앱의 한글 이름으로 바꿔주세요.
    primaryColor: '#3182F6', // 화면에 노출될 앱의 기본 색상으로 바꿔주세요.
    icon: 'https://static.toss.im/appsintoss/30811/d4cacc48-8055-4752-8361-f5425b2cb084.png', // 화면에 노출될 앱의 아이콘 이미지 주소로 바꿔주세요.
  },
  web: {
    host: "172.30.1.78",
    port: 5173,
    commands: {
      dev: "vite --host --mode stg",
      build: "vite build --mode prod",
    },
  },
  permissions: [],
  outdir: "dist",
});
